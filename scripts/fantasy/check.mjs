#!/usr/bin/env node
// Read-only checks on the loaded league history. Exits 1 if anything is wrong.
//   node scripts/fantasy/check.mjs [--season 2026] [--production]
import { connect, readAll } from "./lib/db.mjs";

const argv = process.argv.slice(2);
const only = argv.includes("--season") ? Number(argv[argv.indexOf("--season") + 1]) : null;
const { db } = connect(argv.filter((a) => a !== "--write"));
const seasonOf = (q) => (only ? q.eq("year", only) : q);

const [seasons, teams, games, highs, players, picks, reviews, moves] = await Promise.all([
  readAll(db, "season", "*", seasonOf, "year"), readAll(db, "team", "*", seasonOf), readAll(db, "game", "*", seasonOf, "year,week,home_team"),
  readAll(db, "high_point", "*", seasonOf, "year,week"), readAll(db, "player"), readAll(db, "draft_pick", "*", seasonOf, "year,overall_pick"),
  readAll(db, "player_link_review"), readAll(db, "transaction", "id,year,type,status,transaction_item(id)", seasonOf),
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
  if (!line.length) { if (g.year !== 2018 && !(g.is_bye_week && !g.home_score)) absent.push(`${g.year} W${g.week} ${team.team_name}`); continue; }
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
  return s.year === 2018 || list.every((p, i) => p.overall_pick === i + 1) && list.length ? [] : [`${s.year}: ${list.length} picks`];
}));
report("Every trade and claim has a player", moves.filter((t) => !t.transaction_item.length).map((t) => `${t.year} ${t.type} ${t.id}`), moves.length);
const used = new Set([...lineups, ...picks].map((r) => r.player_id));
report("Every player the league has used is linked", players.filter((p) => used.has(p.id) && ["not linked", "ESPN only"].includes(p.link_method)).map((p) => `${p.name} (${p.position})`), used.size);
const waiting = reviews.filter((r) => !r.resolved_player_id).map((r) => r.name);
if (waiting.length) notes.push(`${waiting.length} players the league never used aren't linked to an NFL record: ${waiting.join(", ")}`);

// Calculated points against the official score, for the player pages.
const weekly = new Map((await Promise.all((only ? [only] : [...new Set(seasons.map((s) => s.year))]).map((y) => readAll(db, "player_week", "player_id,year,week,calculated_points", (q) => q.eq("year", y), "player_id,week")))).flat()
  .map((w) => [`${w.year}:${w.week}:${w.player_id}`, w.calculated_points]));
let same = 0; const differ = [];
for (const l of lineups) {
  if (!l.player_id || l.points == null) continue;
  const { year } = teamById.get(l.team_id), mine = weekly.get(`${year}:${l.week}:${l.player_id}`) ?? 0;
  if (Math.abs(mine - l.points) < 0.02) same++; else differ.push({ year, week: l.week, player: l.player_id, mine, official: l.points });
}
const nameOf = new Map(players.map((p) => [p.id, p.name]));
notes.push(`Calculated points match the official score for ${same} of ${same + differ.length} lineup entries; the official score is shown where they differ`);
for (const [year, rows] of Map.groupBy(differ, (d) => d.year)) notes.push(`  ${year}: ${rows.length} differ, e.g. ${rows.slice(0, 2).map((d) => `${nameOf.get(d.player)} W${d.week} ${d.mine} v ${d.official}`).join("; ")}`);
console.log(notes.map((n) => `· ${n}`).join("\n"));
console.log({ seasons: seasons.length, teams: teams.length, games: games.length, players: players.length, player_weeks: weekly.size, lineup_entries: lineups.length, draft_picks: picks.length, transactions: moves.length });
process.exitCode = problems.length ? 1 : 0;
