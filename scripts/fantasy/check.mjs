#!/usr/bin/env node
// Read-only checks on the loaded league history. Exits 1 if anything is wrong.
//   node scripts/fantasy/check.mjs [--season 2026] [--production]
import { check, connect, readAll } from "./lib/db.mjs";

const argv = process.argv.slice(2);
const only = argv.includes("--season") ? Number(argv[argv.indexOf("--season") + 1]) : null;
const { db } = connect(argv.filter((a) => a !== "--write"));
const seasonOf = (q) => (only ? q.eq("year", only) : q);

const [seasons, teams, games, highs, players, picks, reviews, moves] = await Promise.all([
  readAll(db, "season", "*", seasonOf, "year"), readAll(db, "team", "*", seasonOf), readAll(db, "game", "*", seasonOf, "year,week,home_team"),
  readAll(db, "high_point", "*", seasonOf, "year,week"), readAll(db, "player"), readAll(db, "draft_pick", "*", seasonOf, "year,overall_pick"),
  readAll(db, "player_link_review"), readAll(db, "transaction", "id,year,type,status,transaction_item(id,player_id,to_team_id)", seasonOf),
]);
const lineups = (await Promise.all(teams.map((t) => t.id).reduce((groups, id, i) => { (groups[Math.floor(i / 28)] ??= []).push(id); return groups; }, [])
  .map((ids) => readAll(db, "lineup_entry", "id,team_id,week,player_id,position,is_starter,points,certainty,options", (q) => q.in("team_id", ids))))).flat();

const teamById = new Map(teams.map((t) => [t.id, t]));
const problems = [], notes = [];
const report = (name, bad, total) => {
  console.log(`${bad.length ? "✗" : "✓"} ${name}${total == null ? "" : ` (${total - bad.length} of ${total})`}`);
  for (const line of bad.slice(0, 8)) console.log(`    ${line}`);
  if (bad.length > 8) console.log(`    and ${bad.length - 8} more`);
  problems.push(...bad);
};

const byTeamWeek = Map.groupBy(lineups, (l) => `${l.team_id}:${l.week}`);
const scores = games.flatMap((g) => [[g.home_team, g.home_score, g], [g.away_team, g.away_score, g]]).filter(([m]) => m != null);
const teamOf = new Map(teams.map((t) => [`${t.year}:${t.manager}`, t]));

let complete = 0, gaps = 0; const wrong = [], absent = [];
for (const [manager, score, g] of scores) {
  const team = teamOf.get(`${g.year}:${manager}`);
  const line = (byTeamWeek.get(`${team.id}:${g.week}`) ?? []).filter((l) => l.is_starter);
  if (!line.length) { if (!(g.is_bye_week && !g.home_score)) absent.push(`${g.year} W${g.week} ${team.team_name}`); continue; }
  const sum = line.reduce((n, l) => n + Number(l.points ?? 0), 0);
  if (line.some((l) => l.certainty === "unknown")) { gaps++; continue; }
  // Two 2011 byes were stored as zero. No opponent, so nothing depends on it.
  if (g.is_bye_week && !score) continue;
  if (Math.abs(sum - score) > 0.02) wrong.push(`${g.year} W${g.week} ${team.team_name}: starters ${sum.toFixed(2)}, team ${score}`);
  complete++;
}
report("Starters add up to the team score", wrong, complete);
report("Every game has lineups", absent);
notes.push(`${gaps} team-weeks have an unknown starter`);

const starts = Map.groupBy(lineups.filter((l) => l.player_id), (l) => `${teamById.get(l.team_id).year}:${l.week}:${l.player_id}`);
report("Nobody is on two teams in one week", [...starts].filter(([, rows]) => rows.length > 1).map(([key]) => key), starts.size);

const scored = Map.groupBy(games.filter((g) => !g.is_bye_week), (g) => `${g.year}:${g.week}`);
report("High and low scores match the games", highs.flatMap((h) => {
  const all = (scored.get(`${h.year}:${h.week}`) ?? []).flatMap((g) => [[g.home_team, g.home_score], [g.away_team, g.away_score]]);
  const max = Math.max(...all.map((x) => x[1])), min = Math.min(...all.map((x) => x[1]));
  const ok = Math.abs(h.high_point - max) < 0.02 && Math.abs(h.low_point - min) < 0.02 && all.some(([m, s]) => m === h.high_point_manager && s === max) && all.some(([m, s]) => m === h.low_point_manager && s === min);
  return ok ? [] : [`${h.year} W${h.week}: stored ${h.high_point}/${h.low_point}, games ${max}/${min}`];
}), highs.length);

// ESPN settled level games on bench points, so those have a winner. Its own
// records confirm the two we have (2012 week 12, 2013 week 6).
const level = (g) => (g.year <= 2018 ? ![g.home_team, g.away_team].includes(g.winning_team) : g.winning_team !== null);
report("Winners match the scores", games.filter((g) => !g.is_bye_week && (g.home_score === g.away_score ? level(g) : g.winning_team !== (g.home_score > g.away_score ? g.home_team : g.away_team)))
  .map((g) => `${g.year} W${g.week} ${g.home_team}v${g.away_team} ${g.home_score}-${g.away_score}: winner ${g.winning_team}`), games.length);

// Sleeper has these semifinals and finals wrong. See HAND_CORRECTED in sync-sleeper.mjs.
const CALL_OUTS = [
  // year, week, winner, loser
  [2020, 15, 27, 33], [2020, 15, 31, 29], [2020, 16, 31, 27],
  [2023, 16, 36, 24], [2023, 16, 30, 27], [2023, 17, 36, 30], [2023, 17, 27, 24],
].filter(([year]) => !only || year === only);
report("Call-Out games are as the league played them", CALL_OUTS.filter(([year, week, winner, loser]) => !games.some((g) =>
  g.year === year && g.week === week && g.winning_team === winner && [g.home_team, g.away_team].includes(loser))).map((c) => c.join(" ")), CALL_OUTS.length);

report("Champion won the final, and the Toilet Bowl loser lost it", seasons.filter((s) => s.status === "complete").flatMap((s) => {
  const last = games.filter((g) => g.year === s.year && g.is_winners_bracket && !g.is_bye_week);
  const week = Math.max(...last.map((g) => g.week));
  const final = last.filter((g) => g.week === week && !g.is_toilet_bowl), toilet = last.filter((g) => g.week === week && g.is_toilet_bowl);
  const out = [];
  if (final.length !== 1 || final[0].winning_team !== s.champ) out.push(`${s.year} champion ${s.champ}: ${final.length} finals, won by ${final.map((g) => g.winning_team)}`);
  // The Toilet Bowl started in 2019.
  if ((s.year >= 2019 || s.toilet_bowl_loser) && (toilet.length !== 1 || ![toilet[0].home_team, toilet[0].away_team].includes(s.toilet_bowl_loser) || toilet[0].winning_team === s.toilet_bowl_loser)) out.push(`${s.year} Toilet Bowl loser ${s.toilet_bowl_loser}: ${toilet.length} finals`);
  return out;
}));

report("Playoff seeds run 1 to the number of teams", seasons.flatMap((s) => {
  const list = teams.filter((t) => t.year === s.year);
  const seeds = list.map((t) => t.playoff_seed).sort((a, b) => a - b);
  const inPlayoffs = list.filter((t) => t.made_playoffs).length;
  return seeds.every((x, i) => x === i + 1) && inPlayoffs === s.playoff_team_count ? [] : [`${s.year}: seeds ${seeds}, ${inPlayoffs} of ${s.playoff_team_count} in the playoffs`];
}), seasons.length);

report("Drafts have no gaps", seasons.flatMap((s) => {
  const list = picks.filter((p) => p.year === s.year);
  return list.every((p, i) => p.overall_pick === i + 1) && list.length ? [] : [`${s.year}: ${list.length} picks`];
}));
report("Every trade and claim has a player", moves.filter((t) => !t.transaction_item.length).map((t) => `${t.year} ${t.type} ${t.id}`), moves.length);
const used = new Set([...lineups, ...picks].map((r) => r.player_id));
report("Every player the league has used is linked", players.filter((p) => used.has(p.id) && ["not linked", "ESPN only"].includes(p.link_method)).map((p) => `${p.name} (${p.position})`), used.size);
const waiting = reviews.filter((r) => !r.resolved_player_id).map((r) => r.name);
if (waiting.length) notes.push(`${waiting.length} players the league never used aren't linked to an NFL record: ${waiting.join(", ")}`);

const nameOf = new Map(players.map((p) => [p.id, p.name]));
// The page queries, against numbers worked out by hand. A live season keeps
// growing, so 2026 is only checked through week 15.
const rpc = async (name, args) => check(name, await db.rpc(name, args));
const playerId = (name, position) => players.find((p) => p.name === name && p.position === position)?.id;
const near = (a, b) => a != null && Math.abs(a - b) < 0.02;
const add = (rows, column) => rows.reduce((n, r) => n + Number(r[column] ?? 0), 0);
const expect = (rows) => rows.filter(([year]) => !only || year === only).flatMap(([year, what, got, want]) =>
  ((typeof want === "number" ? near(got, want) : got === want) ? [] : [`${year} ${what}: ${got}, expected ${want}`]));
const [mccaffrey, stafford, chase] = [["Christian McCaffrey", "RB"], ["Matthew Stafford", "QB"], ["Ja'Marr Chase", "WR"]].map((p) => playerId(...p));
const [ccmc, staffordCareer, ccmcWeeks, chaseFinish, draft2025] = await Promise.all([
  rpc("player_career", { player: mccaffrey }), rpc("player_career", { player: stafford }), rpc("player_season", { player: mccaffrey, season_year: 2026 }),
  readAll(db, "player_season_finish", "*", (q) => q.eq("player_id", chase).eq("year", 2025), "year"), rpc("season_draft", { season_year: 2025 }),
]);
const in2024 = staffordCareer.filter((r) => r.year === 2024), through15 = ccmcWeeks.filter((w) => w.week <= 15);
const spell = (manager) => through15.filter((w) => w.manager_name === manager);
const weeksOf = (rows) => `${rows[0]?.week}-${rows.at(-1)?.week}`;
report("Player pages show the right points", expect([
  [2025, "McCaffrey season points", ccmc.find((r) => r.year === 2025)?.season_points, 404.9],
  [2026, "McCaffrey for Elias", ccmc.find((r) => r.year === 2026 && r.manager_name === "elias zani")?.start_points, 144],
  [2026, "McCaffrey's weeks with Elias", weeksOf(spell("elias zani")), "1-7"],
  [2026, "McCaffrey for Aaron through week 15", add(spell("aaron zani").filter((w) => w.is_starter), "points"), 168.9],
  [2026, "McCaffrey's weeks with Aaron through week 15", weeksOf(spell("aaron zani")), "8-15"],
  [2026, "McCaffrey through week 15", add(through15, "points"), 312.9],
  [2024, "Stafford's managers", new Set(in2024.map((r) => r.manager_id)).size, 4],
  [2024, "Stafford's starts, bench and no team", add(in2024, "start_points") + add(in2024, "bench_points") + (in2024[0]?.season_no_team_points ?? 0), 214.58],
  [2025, "Chase points", chaseFinish[0]?.points, 290],
  [2025, "Chase finish", chaseFinish[0]?.finish, 4],
  [2025, "Chase finish on the draft page", draft2025.find((d) => d.player_id === chase)?.finish, 4],
]));
if (!only) {
  const records = Map.groupBy(await rpc("league_records"), (r) => r.record);
  const low = records.get("lowest_score") ?? [], first = low[0];
  const lowest = Math.min(...games.filter((g) => !g.is_bye_week).flatMap((g) => [g.home_score, g.away_score]).filter((s) => s > 0));
  report("League records are full and leave out zeros", [
    ...[...records].filter(([, rows]) => rows.length !== 5).map(([name, rows]) => `${name}: ${rows.length} rows`),
    ...(records.size === 10 ? [] : [`${records.size} records, expected 10`]),
    ...low.filter((r) => !(r.value > 0)).map((r) => `lowest score of ${r.value}`),
    ...(near(first?.value, lowest) ? [] : [`lowest score ${first?.value}, games say ${lowest}`]),
    ...(lowest < 33 || (first?.manager_name === "chad jewell" && first.year === 2011 && first.week === 7) ? [] : [`lowest score is ${first?.manager_name}, ${first?.year} W${first?.week}`]),
  ]);
}

// Stored move counts only cover pickups through 2018, but add drops with no
// pickup from 2019. The records have to use pickups for both.
if (!only) {
  const pickups = new Map();
  for (const t of moves) {
    if (t.status !== "complete" || !["waiver", "free_agent"].includes(t.type)) continue;
    for (const team of new Set(t.transaction_item.filter((i) => i.player_id && i.to_team_id).map((i) => i.to_team_id))) pickups.set(team, (pickups.get(team) ?? 0) + 1);
  }
  const counted = teams.map((t) => ({ ...t, pickups: t.year < 2018 ? t.transactions : pickups.get(t.id) ?? 0 }));
  report("Stored 2018 moves are the pickups, and later ones are never fewer", counted.filter((t) => (t.year === 2018 ? t.transactions !== t.pickups : t.transactions < t.pickups))
    .map((t) => `${t.year} ${t.team_name}: stored ${t.transactions}, ${t.pickups} pickups`), counted.filter((t) => t.year >= 2018).length);

  const [standings, records, teamSeasons] = await Promise.all([rpc("league_standings"), rpc("league_records"), readAll(db, "team_season", "team_id,year,manager_id,team_name,pickups", (q) => q, "team_id")]);
  const average = (manager) => { const own = counted.filter((t) => t.manager === manager); return add(own, "pickups") / own.length; };
  const off = (got, want) => !(Math.abs(got - want) <= 0.0501);
  report("Pickups a season count only pickups, in every season", standings.filter((s) => off(s.pickups_per_season, average(s.id)))
    .map((s) => `${s.name}: ${s.pickups_per_season}, expected ${average(s.id).toFixed(1)}`), standings.length);
  report("Season page pickups add up to the league home's", standings.filter((s) => {
    const own = teamSeasons.filter((t) => t.manager_id === s.id);
    return !own.length || off(s.pickups_per_season, add(own, "pickups") / own.length);
  }).map((s) => `${s.name}: league home has ${s.pickups_per_season} a season`), standings.length);
  const pickupsOf = new Map(counted.map((t) => [t.id, t.pickups]));
  report("Each team's season pickups match its saved moves", teamSeasons.filter((t) => t.pickups !== pickupsOf.get(t.team_id))
    .map((t) => `${t.year} ${t.team_name}: ${t.pickups}, expected ${pickupsOf.get(t.team_id)}`), counted.length);
  const averages = standings.filter((s) => s.is_active).map((s) => average(s.id)).sort((a, b) => b - a);
  report("Pickup records list the right five", [["most_pickups", averages], ["fewest_pickups", [...averages].reverse()]].flatMap(([name, want]) => {
    const rows = records.filter((r) => r.record === name).sort((a, b) => a.place - b.place);
    return want.slice(0, 5).flatMap((value, i) => (rows[i] && !off(rows[i].value, value) && !off(rows[i].value, average(rows[i].manager_id)) ? [] : [`${name} ${i + 1}: ${rows[i]?.manager_name} ${rows[i]?.value}, expected ${value.toFixed(1)}`]));
  }));
}

// Points after a trade or claim have to come from that team's own starts, and a
// start belongs to one pickup only.
const lineupOf = new Map(lineups.filter((l) => l.is_starter && l.player_id).map((l) => [`${l.team_id}:${l.player_id}:${l.week}`, Number(l.points ?? 0)]));
const afterMoves = (await Promise.all(seasons.map(async ({ year }) => {
  const [trades, bids] = await Promise.all([rpc("trade_history", { season_year: year }), rpc("season_waiver_bids", { season_year: year })]);
  return [...trades.filter((t) => t.player_id && t.to_manager_id).map((t) => ({ ...t, manager_id: t.to_manager_id })), ...bids].map((m) => ({ ...m, year, team: teamOf.get(`${year}:${m.manager_id}`)?.id }));
}))).flat();
const claimed = new Set();
report("Points after a move are that team's own starts, counted once", afterMoves.filter((m) => {
  const keys = m.start_weeks_after.map((week) => `${m.team}:${m.player_id}:${week}`);
  const isRight = keys.every((key) => lineupOf.has(key) && !claimed.has(key)) && m.start_weeks_after.every((week) => week >= m.week)
    && keys.length === m.starts_after && Math.abs(keys.reduce((sum, key) => sum + lineupOf.get(key), 0) - m.start_points_after) < 0.005;
  keys.forEach((key) => claimed.add(key));
  return !isRight;
}).map((m) => `${m.year} W${m.week} ${m.player_name}: ${m.start_points_after} in weeks ${m.start_weeks_after}`), afterMoves.length);

// Calculated points against the official score, for the player pages.
const weekly = new Map((await Promise.all((only ? [only] : [...new Set(seasons.map((s) => s.year))]).map((y) => readAll(db, "player_week", "player_id,year,week,calculated_points", (q) => q.eq("year", y), "player_id,week")))).flat()
  .map((w) => [`${w.year}:${w.week}:${w.player_id}`, w.calculated_points]));

// Season totals rebuilt from the tables: official points for weeks on a team,
// calculated points for weeks with no lineup entry.
const lastWeek = new Map(seasons.map((s) => [s.year, Math.min(s.current_week ?? Infinity, s.total_weeks)]));
const rebuilt = new Map(), onTeam = new Set(), blank = () => ({ start: 0, bench: 0, none: 0 });
const totalFor = (key) => rebuilt.get(key) ?? rebuilt.set(key, blank()).get(key);
for (const l of lineups) {
  if (!l.player_id) continue;
  const { year } = teamById.get(l.team_id);
  onTeam.add(`${year}:${l.week}:${l.player_id}`);
  totalFor(`${year}:${l.player_id}`)[l.is_starter ? "start" : "bench"] += Number(l.points ?? 0);
}
for (const [key, points] of weekly) {
  const [year, week, player] = key.split(":");
  if (Number(week) <= lastWeek.get(Number(year)) && !onTeam.has(key)) totalFor(`${year}:${player}`).none += Number(points);
}
const finishes = await readAll(db, "player_season_finish", "year,player_id,points", seasonOf, "year,player_id");
const finishPoints = new Map(finishes.map((f) => [`${f.year}:${f.player_id}`, f.points]));
const leagueSeasons = [...new Set(lineups.filter((l) => l.player_id).map((l) => `${teamById.get(l.team_id).year}:${l.player_id}`))];
report("Starts, bench and no-team weeks add up to season points", leagueSeasons.filter((key) => {
  const t = totalFor(key);
  return !near(t.start + t.bench + t.none, finishPoints.get(key) ?? 0);
}), leagueSeasons.length);
report("Player pages split the season the same way", [[mccaffrey, ccmc], [stafford, staffordCareer]].flatMap(([id, rows]) => rows.filter((r) => {
  const t = rebuilt.get(`${r.year}:${id}`) ?? blank();
  return (!only || r.year === only) && !(near(r.season_start_points, t.start) && (r.full_rosters_known
    ? near(r.season_bench_points, t.bench) && near(r.season_no_team_points, t.none) : near(r.season_unstarted_points, t.none)));
}).map((r) => `${nameOf.get(id)} ${r.year}`)));

// Seasons where the player scored in the NFL after ours had ended.
const weeklyBars = [["Christian McCaffrey", "RB", 2025, 404.9], ["Derrick Henry", "RB", 2024, 306.3], ["Josh Allen", "QB", 2018, 167.6]].filter(([, , year]) => !only || year === only);
report("Weekly points add up to season points", (await Promise.all(weeklyBars.map(async ([name, position, year, want]) => {
  const player = playerId(name, position);
  const [weeks, career] = await Promise.all([rpc("player_season", { player, season_year: year }), rpc("player_career", { player })]);
  const bars = add(weeks, "points"), season = career.find((r) => r.year === year)?.season_points;
  return near(bars, want) && near(season, want) ? [] : [`${name} ${year}: weeks ${bars.toFixed(2)}, season ${season}, expected ${want}`];
}))).flat(), weeklyBars.length);

let same = 0; const differ = [];
for (const l of lineups) {
  if (!l.player_id || l.points == null) continue;
  const { year } = teamById.get(l.team_id), mine = weekly.get(`${year}:${l.week}:${l.player_id}`) ?? 0;
  if (Math.abs(mine - l.points) < 0.02) same++; else differ.push({ year, week: l.week, player: l.player_id, mine, official: l.points });
}
notes.push(`Calculated points match the official score for ${same} of ${same + differ.length} lineup entries; the official score is shown where they differ`);
for (const [year, rows] of Map.groupBy(differ, (d) => d.year)) notes.push(`  ${year}: ${rows.length} differ, e.g. ${rows.slice(0, 2).map((d) => `${nameOf.get(d.player)} W${d.week} ${d.mine} v ${d.official}`).join("; ")}`);
console.log(notes.map((n) => `· ${n}`).join("\n"));
console.log({ seasons: seasons.length, teams: teams.length, games: games.length, players: players.length, player_weeks: weekly.size, lineup_entries: lineups.length, draft_picks: picks.length, transactions: moves.length });
process.exitCode = problems.length ? 1 : 0;
