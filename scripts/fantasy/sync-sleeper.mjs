#!/usr/bin/env node
// Brings one or more Sleeper seasons up to date. The Tuesday job and the
// first full load are the same code, and running it twice changes nothing.
//
//   node scripts/fantasy/sync-sleeper.mjs                          # this season, last three weeks
//   node scripts/fantasy/sync-sleeper.mjs --season 2019-2026 --weeks all
//   node scripts/fantasy/sync-sleeper.mjs --season 2018 --stats-only
//   add --write to save, --production to allow a remote database
import { gzipSync } from "node:zlib";
import { connect, check, deleteWhere, insertAll, readAll, refreshStats, upsertAll } from "./lib/db.mjs";
import { NFL_PLAYERS_URL, SLEEPER, getJson, getText, mapLimit, parseCsv, sleeperStatsUrl } from "./lib/fetch.mjs";
import { POSITIONS, nflDirectory, sleeperDirectory } from "./lib/players.mjs";
import { PlayerStore } from "./lib/player-store.mjs";
import { fullStats, rulesFromSleeper, scoreStats, statsFromSleeper } from "./lib/scoring.mjs";
import {
  gamesFrom, highPointFrom, keepUndone, lineupFrom, moveCounts, nflTeam, position, seasonFrom, seedsFrom, sleeperIds, transactionFrom,
} from "./lib/sleeper.mjs";

const { managers: MANAGER_BY_USER, leagues: LEAGUES } = sleeperIds();

// Weeks changed by a Call-Out, where the No. 1 seed picks its semifinal opponent.
// Sleeper couldn't record these, so its pairings and 2023 champion are wrong and
// the stored games are right. Austin confirmed Matt won 2023.
//   2020 week 15: Elias called out Zachary (Sleeper has Elias v Aaron)
//   2023 week 16: Matt called out Foged (Sleeper has Matt v Alex), which also
//                 changed the week 17 final and third-place game
// Lineups and scores belong to a team's week, so they match Sleeper either way.
const HAND_CORRECTED = { 2020: [15], 2023: [16, 17] };

const argv = process.argv.slice(2);
const option = (name, fallback) => (argv.includes(name) ? argv[argv.indexOf(name) + 1] : fallback);
const statsOnly = argv.includes("--stats-only");
const allWeeks = option("--weeks", "recent") === "all";
const { db, write } = connect(argv);

const range = (a, b) => Array.from({ length: Math.max(0, b - a + 1) }, (_, i) => a + i);
const [from, to = from] = option("--season", (await getJson(`${SLEEPER}/state/nfl`)).league_season).split("-").map(Number);
if (!statsOnly && !LEAGUES[to]) await findNewLeague(to);

const [nflCsv, dump] = await Promise.all([getText(NFL_PLAYERS_URL), getJson(`${SLEEPER}/players/nfl`)]);
const directory = sleeperDirectory(dump);
const players = await PlayerStore.load(db, nflDirectory(parseCsv(nflCsv)), directory);

let failed = false;
for (const year of range(from, to)) {
  let run;
  if (write) run = check("import_run", await db.from("import_run").insert({ year, source: statsOnly ? "sleeper stats" : "sleeper", status: "running" }).select("id").single());
  try {
    const rawPath = await syncSeason(year);
    if (run) check("import_run", await db.from("import_run").update({ status: "succeeded", raw_path: rawPath, finished_at: new Date().toISOString() }).eq("id", run.id));
  } catch (error) {
    failed = true;
    console.error(`${year} failed: ${error.message}`);
    if (run) await db.from("import_run").update({ status: "failed", error: String(error.message).slice(0, 2000), finished_at: new Date().toISOString() }).eq("id", run.id);
  }
}
if (write) await refreshStats(db);
process.exitCode = failed ? 1 : 0;

/** A renewed league gets a new ID that points back at last year's. */
async function findNewLeague(year) {
  const last = LEAGUES[year - 1];
  if (!last) return;
  for (const { owner_id } of await getJson(`${SLEEPER}/league/${last}/rosters`)) {
    if (!owner_id) continue;
    const next = (await getJson(`${SLEEPER}/user/${owner_id}/leagues/nfl/${year}`))?.find((l) => l.previous_league_id === last);
    if (next) { LEAGUES[year] = next.league_id; return; }
  }
}

async function syncSeason(year) {
  const raw = {};
  const fetchRaw = async (name, url) => (raw[name] = await getJson(url));
  if (statsOnly) {
    const rules = Object.fromEntries((await readAll(db, "season_scoring", "stat,points", (q) => q.eq("year", year), "stat")).map((r) => [r.stat, r.points]));
    if (!Object.keys(rules).length) throw new Error(`no scoring rules stored for ${year}`);
    const rows = await playerWeeks(year, range(1, year < 2021 ? 17 : 18), rules, fetchRaw);
    console.log(year, { player_weeks: rows.length });
    if (write) { await players.save(db); await savePlayerWeeks(rows); }
    return write ? saveRaw(year, raw) : null;
  }

  const leagueId = LEAGUES[year];
  if (!leagueId) throw new Error(`no Sleeper league listed for ${year}`);
  const at = (p) => `${SLEEPER}/league/${leagueId}${p}`;
  const [league, users, rosters, winners, losers, drafts] = await mapLimit(
    ["", "/users", "/rosters", "/winners_bracket", "/losers_bracket", "/drafts"], (p) => fetchRaw(p.slice(1) || "league", at(p)));
  const { champ_roster, toilet_bowl_loser_roster, ...season } = seasonFrom(league, winners ?? [], losers ?? []);
  const lastWeek = season.current_week ?? 0;
  // Stats get corrected for a couple of weeks after a game.
  const firstWeek = allWeeks ? 1 : Math.max(1, lastWeek - 2);
  const weeks = range(firstWeek, lastWeek);
  const rules = rulesFromSleeper(league.scoring_settings);
  const seeds = seedsFrom(rosters, winners ?? []);

  const existing = await readAll(db, "team", "*", (q) => q.eq("year", year));
  const stored = new Map(existing.map((t) => [t.manager, t]));
  const userById = new Map(users.map((u) => [u.user_id, u]));
  const managerOf = new Map(rosters.map((r) => {
    const manager = MANAGER_BY_USER[r.owner_id];
    if (!manager) throw new Error(`Roster ${r.roster_id} belongs to an unknown Sleeper user (${userById.get(r.owner_id)?.display_name}). Add them to SLEEPER_IDS.`);
    return [r.roster_id, manager];
  }));

  // Transactions can still be corrected in recent weeks; counts need them all.
  const [matchupWeeks, transactionWeeks, picks] = await Promise.all([
    mapLimit(weeks, (w) => fetchRaw(`matchups/${w}`, at(`/matchups/${w}`)), 2),
    mapLimit(range(1, Math.min(18, season.status === "complete" ? season.total_weeks + 1 : lastWeek + 1)), (w) => fetchRaw(`transactions/${w}`, at(`/transactions/${w}`)), 2),
    drafts[0]?.status === "complete" ? fetchRaw("picks", `${SLEEPER}/draft/${drafts[0].draft_id}/picks`) : [],
  ]);
  const undone = await readAll(db, "transaction", "id,source_id", (q) => q.eq("year", year).eq("status", "undone"));
  const allTransactions = keepUndone(transactionWeeks.flat(), undone.map((t) => t.source_id));
  const counts = moveCounts(allTransactions);
  const picksBySlot = new Map(picks.filter((p) => p.round === 1).map((p) => [p.roster_id, p.draft_slot]));

  const teams = rosters.map((r) => {
    const user = userById.get(r.owner_id), manager = managerOf.get(r.roster_id), old = stored.get(manager);
    // A finished season keeps the name and picture it ended with.
    const keep = old && season.status === "complete";
    return {
      year, manager, division: old?.division ?? 0,
      team_name: keep ? old.team_name : user?.metadata?.team_name || `Team ${user?.display_name}`,
      logo: keep ? old.logo : user?.metadata?.avatar ?? null,
      platform_team_id: r.roster_id, playoff_seed: seeds.get(r.roster_id),
      made_playoffs: winners?.length ? winners.some((g) => g.t1 === r.roster_id || g.t2 === r.roster_id) : false,
      draft_position: picksBySlot.get(r.roster_id) ?? null,
      trades: counts.trades.get(r.roster_id) ?? 0, transactions: counts.moves.get(r.roster_id) ?? 0,
    };
  });

  const context = { regularSeasonWeeks: season.regular_season_weeks, winners: winners ?? [], losers: losers ?? [], seeds };
  const games = [], highPoints = [];
  weeks.forEach((week, i) => {
    const weekGames = gamesFrom(week, matchupWeeks[i], context);
    const { high, low } = highPointFrom(weekGames);
    highPoints.push({ year, week, high_point: high.points, high_point_manager: managerOf.get(high.roster), low_point: low.points, low_point_manager: managerOf.get(low.roster) });
    for (const { home, away, winner, ...g } of weekGames)
      games.push({ year, ...g, home_team: managerOf.get(home), away_team: managerOf.get(away) ?? null, winning_team: managerOf.get(winner) ?? null });
  });

  const storedGames = await readAll(db, "game", "*", (q) => q.eq("year", year).gte("week", firstWeek).lte("week", lastWeek), "week,home_team");
  const { champ, toilet_bowl_loser } = keepCorrections(year, games, storedGames, seeds, managerOf,
    { champ: managerOf.get(champ_roster) ?? null, toilet_bowl_loser: managerOf.get(toilet_bowl_loser_roster) ?? null },
    check("season", await db.from("season").select("champ,status").eq("year", year).maybeSingle()));

  const lineups = weeks.flatMap((week, i) => matchupWeeks[i].flatMap((m) =>
    lineupFrom(m, league.roster_positions).map((l) => ({ week, roster: m.roster_id, ...l, player: players.fromSleeper(l.sleeper_id) }))));
  const transactions = allTransactions.map(transactionFrom).filter(Boolean);
  for (const t of transactions) for (const item of t.items) if (item.sleeper_id) item.player = players.fromSleeper(item.sleeper_id);
  const draftRows = picks.map((p) => ({ year, overall_pick: p.pick_no, round: p.round, pick_in_round: ((p.pick_no - 1) % rosters.length) + 1, roster: p.roster_id, player: players.fromSleeper(p.player_id) }));
  const finals = season.status !== "complete" ? [] : rosters.flatMap((r) => (r.players ?? []).map((id) => ({
    roster: r.roster_id, player: players.fromSleeper(id),
    slot: r.reserve?.includes(id) ? "IR" : r.starters?.includes(id) ? position(league.roster_positions.filter((s) => s !== "BN")[r.starters.indexOf(id)]) : "BN",
  })));
  const statWeeks = season.status === "complete" && allWeeks ? range(1, year < 2021 ? 17 : 18) : weeks;
  const stats = await playerWeeks(year, statWeeks, rules, fetchRaw);

  await reportChanges(year, { ...season, champ, toilet_bowl_loser }, teams, games, stored, storedGames);
  console.log(year, season.status, {
    weeks: weeks.length ? `${weeks[0]}-${weeks.at(-1)}` : "none", games: games.length, lineup_entries: lineups.length, transactions: transactions.length,
    draft_picks: draftRows.length, final_roster: finals.length, player_weeks: stats.length, new_players: players.added.length, to_review: players.reviews.map((r) => r.name),
  });
  if (!write) return null;

  await players.save(db);
  check("season", await db.from("season").upsert({
    ...season, champ, toilet_bowl_loser, divisions: 1, platform: "sleeper", last_synced_at: new Date().toISOString(),
  }, { onConflict: "year" }));
  await replaceScoring(year, rules);
  const saved = await upsertAll(db, "team", teams, "year,manager", "id,platform_team_id");
  const teamOf = new Map(saved.map((t) => [t.platform_team_id, t.id]));
  await upsertAll(db, "game", games, "year,week,home_team");
  // A changed pairing can leave the same matchup behind under the other home team.
  const current = new Set(games.map((g) => `${g.week}:${g.home_team}`));
  for (const g of storedGames.filter((g) => !current.has(`${g.week}:${g.home_team}`)))
    await deleteWhere(db, "game", (q) => q.eq("year", year).eq("week", g.week).eq("home_team", g.home_team));
  await upsertAll(db, "high_point", highPoints, "year,week");
  await savePlayerWeeks(stats);

  // Save first, then clear leftovers, so a crash never leaves a week empty.
  const keptLineups = await upsertAll(db, "lineup_entry", lineups.map((l) => ({
    team_id: teamOf.get(l.roster), week: l.week, player_id: l.player.id, position: l.player.position, slot: l.slot, is_starter: l.is_starter, points: l.points, certainty: "confirmed",
  })), "team_id,week,player_id", "id");
  await clearLeftovers("lineup_entry", keptLineups, (q) => q.in("team_id", [...teamOf.values()]).gte("week", firstWeek).lte("week", lastWeek));

  const keptTransactions = await upsertAll(db, "transaction", transactions.map(({ items, ...t }) => ({ year, ...t })), "source_id", "id,source_id");
  const transactionId = new Map(keptTransactions.map((t) => [t.source_id, t.id]));
  const oldItems = await readAll(db, "transaction_item", "id,transaction!inner(year)", (q) => q.eq("transaction.year", year));
  await insertAll(db, "transaction_item", transactions.flatMap((t) => t.items.map((i) => ({
    transaction_id: transactionId.get(t.source_id), player_id: i.player?.id ?? null, faab: i.faab,
    from_team_id: teamOf.get(i.from) ?? null, to_team_id: teamOf.get(i.to) ?? null,
  }))));
  for (let i = 0; i < oldItems.length; i += 200) await deleteWhere(db, "transaction_item", (q) => q.in("id", oldItems.slice(i, i + 200).map((r) => r.id)));

  await upsertAll(db, "draft_pick", draftRows.map(({ roster, player, ...d }) => ({ ...d, team_id: teamOf.get(roster), player_id: player.id })), "year,overall_pick");
  if (finals.length) {
    await deleteWhere(db, "final_roster", (q) => q.in("team_id", [...teamOf.values()]));
    await insertAll(db, "final_roster", finals.map((f) => ({ team_id: teamOf.get(f.roster), player_id: f.player.id, slot: f.slot })));
  }
  return saveRaw(year, raw);
}

async function playerWeeks(year, weeks, rules, fetchRaw) {
  const pages = await mapLimit(weeks, (w) => fetchRaw(`stats/${w}`, sleeperStatsUrl(year, w)), 3);
  return pages.flatMap((page, i) => page.flatMap((line) => {
    const known = directory.get(line.player_id);
    const place = known?.position ?? position(line.player?.position);
    if (!line.stats?.gp || !POSITIONS.has(place)) return [];
    const stats = statsFromSleeper(line.stats);
    if (!Object.keys(stats).length) return [];
    const player = players.fromSleeper(line.player_id, {
      sleeper_id: line.player_id, name: `${line.player?.first_name} ${line.player?.last_name}`, position: place, birth_date: null, gsis_id: null, espn_id: null,
    });
    return [{ player, year, week: weeks[i], nfl_team: nflTeam(line.team), opponent: nflTeam(line.opponent), ...fullStats(stats), calculated_points: scoreStats(stats, rules), source: "sleeper" }];
  }));
}

function savePlayerWeeks(rows) {
  return upsertAll(db, "player_week", rows.map(({ player, ...r }) => ({ player_id: player.id, ...r })), "player_id,year,week");
}

async function replaceScoring(year, rules) {
  await upsertAll(db, "season_scoring", Object.entries(rules).map(([stat, points]) => ({ year, stat, points })), "year,stat");
  await deleteWhere(db, "season_scoring", (q) => q.eq("year", year).not("stat", "in", `(${Object.keys(rules).join(",")})`));
}

async function clearLeftovers(table, kept, scope) {
  const keep = new Set(kept.map((r) => r.id));
  const stale = (await readAll(db, table, "id", scope)).filter((r) => !keep.has(r.id)).map((r) => r.id);
  for (let i = 0; i < stale.length; i += 200) await deleteWhere(db, table, (q) => q.in("id", stale.slice(i, i + 200)));
  if (stale.length) console.log(`  removed ${stale.length} outdated ${table} rows`);
}

async function saveRaw(year, raw) {
  const name = `sleeper/${year}/${new Date().toISOString().slice(0, 10)}${statsOnly ? "-stats" : allWeeks ? "-full" : ""}.json.gz`;
  check("raw backup", await db.storage.from("fantasy-raw").upload(name, gzipSync(JSON.stringify(raw)), { contentType: "application/gzip", upsert: true }));
  return name;
}

/** Swaps in stored games for hand-corrected weeks, and refuses any other surprise in a finished season. */
function keepCorrections(year, games, storedGames, seeds, managerOf, results, storedSeason) {
  const pair = (g) => [g.home_team, g.away_team ?? 0].sort((a, b) => a - b).join("v");
  const seedOf = new Map([...managerOf].map(([roster, manager]) => [manager, seeds.get(roster)]));
  const corrected = HAND_CORRECTED[year] ?? [];
  for (const week of new Set(games.map((g) => g.week))) {
    const before = storedGames.filter((g) => g.week === week);
    const after = games.filter((g) => g.week === week);
    const pairs = new Set(after.map(pair));
    const only = before.filter((g) => !pairs.has(pair(g)));
    if (!before.length || !only.length) continue;
    if (!corrected.includes(week)) {
      // Before the playoffs settle, pairings are Sleeper's to change.
      if (storedSeason?.status === "complete") throw new Error(`week ${week} pairs different teams than the stored season. Check it by hand, then list it in HAND_CORRECTED if the stored games are right.`);
      continue;
    }
    const kept = new Set(before.map(pair));
    for (const g of after.filter((g) => !kept.has(pair(g)))) games.splice(games.indexOf(g), 1);
    for (const { created_at, ...g } of only)
      games.push({ ...g, home_seed: seedOf.get(g.home_team), away_seed: g.away_team ? seedOf.get(g.away_team) : null });
  }
  if (storedSeason?.champ && results.champ !== storedSeason.champ) {
    if (!corrected.length) throw new Error(`Sleeper says manager ${results.champ} won, but ${storedSeason.champ} is stored. Check it by hand.`);
    results = { ...results, champ: storedSeason.champ };
  }
  return results;
}

/** What would differ from the rows already stored. */
async function reportChanges(year, season, teams, games, stored, storedGames) {
  const lines = [];
  const old = check("season", await db.from("season").select("*").eq("year", year).maybeSingle());
  const compare = (label, before, after, keys) => {
    for (const k of keys) if ((before[k] ?? null) !== (after[k] ?? null)) lines.push(`${label} ${k}: ${before[k]} → ${after[k]}`);
  };
  if (old) compare("season", old, season, ["champ", "toilet_bowl_loser", "regular_season_weeks", "playoff_team_count", "total_weeks"]);
  for (const t of teams) if (stored.has(t.manager)) compare(`team ${t.manager}`, stored.get(t.manager), t, ["team_name", "playoff_seed", "made_playoffs", "trades", "transactions"]);
  const before = new Map(storedGames.map((g) => [`${g.week}:${g.home_team}`, g]));
  for (const g of games) {
    const b = before.get(`${g.week}:${g.home_team}`);
    if (b) compare(`game W${g.week} ${g.home_team}v${g.away_team}`, b, g, ["away_team", "home_score", "away_score", "winning_team", "is_playoffs", "is_toilet_bowl", "is_winners_bracket", "is_bye_week", "home_seed", "away_seed"]);
    else if (before.size) lines.push(`game W${g.week} ${g.home_team}v${g.away_team}: new`);
  }
  const quiet = lines.filter((l) => !/seed|trades|transactions/.test(l));
  if (lines.length) console.log(`  ${year}: ${lines.length} stored values would change\n    ${(argv.includes("--verbose") ? lines : quiet).join("\n    ")}`);
}
