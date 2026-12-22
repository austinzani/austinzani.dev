#!/usr/bin/env node
// Loads the recovered ESPN seasons (2011-17) from the export folder. One-time,
// but safe to repeat: it replaces what it loaded before.
//
//   node scripts/fantasy/import-espn.mjs --from <import folder> [--write] [--production]
import fs from "node:fs";
import path from "node:path";
import { connect, check, deleteWhere, insertAll, readAll, upsertAll } from "./lib/db.mjs";
import { NFL_PLAYERS_URL, SLEEPER, getJson, getText, parseCsv } from "./lib/fetch.mjs";
import { nflDirectory, sleeperDirectory } from "./lib/players.mjs";
import { PlayerStore } from "./lib/player-store.mjs";
import { fullStats, scoreStats } from "./lib/scoring.mjs";
import { nflTeam } from "./lib/sleeper.mjs";

const argv = process.argv.slice(2);
const folder = argv[argv.indexOf("--from") + 1];
const { db, write } = connect(argv);
const load = (name) => JSON.parse(fs.readFileSync(path.join(folder, `${name}.json`), "utf8"));
const [lineups, drafts, finals, matchups, seasons, weeks] =
  ["lineups", "drafts", "final_rosters", "matchups", "seasons", "player_weeks"].map(load);

const [nflCsv, dump] = await Promise.all([getText(NFL_PLAYERS_URL), getJson(`${SLEEPER}/players/nfl`)]);
const players = await PlayerStore.load(db, nflDirectory(parseCsv(nflCsv)), sleeperDirectory(dump));
const inEspnYears = (q) => q.gte("year", 2011).lte("year", 2017);
const [teams, games] = await Promise.all([
  readAll(db, "team", "id,year,manager,team_name", inEspnYears),
  readAll(db, "game", "year,week,home_team,away_team,home_score,away_score", inEspnYears, "year,week,home_team"),
]);

// ESPN team numbers mean nothing outside a season, so find each team by its
// weekly scores rather than trusting names.
const scores = new Map();
const note = (key, week, points) => scores.set(key, { ...scores.get(key), [week]: points });
for (const g of games) {
  note(`db:${g.year}:${g.home_team}`, g.week, g.home_score);
  if (g.away_team) note(`db:${g.year}:${g.away_team}`, g.week, g.away_score);
}
for (const m of matchups) {
  note(`espn:${m.year}:${m.home}`, m.week, m.home_points);
  if (m.away) note(`espn:${m.year}:${m.away}`, m.week, m.away_points);
}
const teamByEspn = new Map();
for (const key of [...scores.keys()].filter((k) => k.startsWith("espn:"))) {
  const [, year, espnTeam] = key.split(":").map(Number);
  const mine = scores.get(key);
  const ranked = teams.filter((t) => t.year === year).map((t) => {
    const theirs = scores.get(`db:${year}:${t.manager}`) ?? {};
    const shared = Object.keys(mine).filter((w) => theirs[w] != null);
    return { team: t, off: shared.filter((w) => Math.abs(theirs[w] - mine[w]) > 0.011).length, shared: shared.length };
  }).sort((a, b) => a.off - b.off);
  if (ranked[0].off > 1 || ranked[1].off < 5) throw new Error(`Can't place ESPN team ${espnTeam} in ${year}: ${JSON.stringify(ranked.slice(0, 2))}`);
  if (ranked[0].off) console.log(`  ${year} ${ranked[0].team.team_name}: ${ranked[0].off} week differs from the stored score`);
  teamByEspn.set(`${year}:${espnTeam}`, ranked[0].team);
}
if (new Set([...teamByEspn.values()].map((t) => t.id)).size !== teams.length) throw new Error("Some stored teams have no ESPN team");
const team = (year, number) => teamByEspn.get(`${year}:${number}`).id;

// Players, in order of how much we know about them.
for (const w of weeks) w.player = players.fromEspn({ espn_id: w.espn_id, gsis_id: w.gsis, name: w.name, position: w.position });
for (const row of [...finals, ...drafts, ...lineups]) if (row.espn_id) row.player = players.fromEspn(row);
for (const l of lineups) for (const o of l.options ?? []) o.player = players.fromEspn({ ...o, position: l.position?.split("/")[0] });

// Score every stat line with our own rules and compare with the checked calculation.
const rules = new Map(seasons.map((s) => [s.year, s.rules]));
let compared = 0; const off = [];
const playerWeeks = new Map();
for (const w of weeks) {
  const points = scoreStats(w.stats, rules.get(w.year));
  if (w.expect != null) { compared++; if (Math.abs(points - w.expect) > 0.011) off.push(`${w.year} W${w.week} ${w.name}: ${points}, expected ${w.expect}`); }
  playerWeeks.set(`${w.year}:${w.week}:${players.rows.indexOf(w.player)}`, { w, points });
}
console.log(`Scoring: ${compared - off.length} of ${compared} match the recovery's calculation`, off.slice(0, 5));

// 2018 added a point per catch and took one off for a missed extra point.
// Checked against ESPN's own settings for that season.
const RULES_2018 = { ...rules.get(2017), rec: 1, xpmiss: -1 };
const scoring = [...rules, [2018, RULES_2018]].flatMap(([year, r]) => Object.entries(r).map(([stat, points]) => ({ year, stat, points })));

console.log({
  teams: teamByEspn.size, players_new: players.added.length, player_weeks: playerWeeks.size, lineup_entries: lineups.length,
  draft_picks: drafts.length, final_roster: finals.length, scoring_rules: scoring.length, to_review: players.reviews.map((r) => r.name),
});
if (!write) process.exit(0);

await players.save(db);
const teamIds = teams.map((t) => t.id);
for (const s of seasons)
  check("season", await db.from("season").update({ roster_slots: s.slots, platform_league_id: "x" }).eq("year", s.year));
check("season", await db.from("season").update({ platform_league_id: "x" }).eq("year", 2018));
const firstRound = new Map(drafts.filter((d) => d.round === 1).map((d) => [team(d.year, d.team), d.pick]));
for (const [key, t] of teamByEspn)
  check("team", await db.from("team").update({ platform_team_id: Number(key.split(":")[1]), draft_position: firstRound.get(t.id) ?? null }).eq("id", t.id));

await deleteWhere(db, "season_scoring", (q) => q.lte("year", 2018));
await insertAll(db, "season_scoring", scoring);
await upsertAll(db, "player_week", [...playerWeeks.values()].map(({ w, points }) => ({
  player_id: w.player.id, year: w.year, week: w.week, nfl_team: nflTeam(w.team), opponent: nflTeam(w.opp),
  ...fullStats(w.stats), calculated_points: points, source: "nflverse",
})), "player_id,year,week");
await deleteWhere(db, "lineup_entry", (q) => q.in("team_id", teamIds));
await insertAll(db, "lineup_entry", lineups.map((l) => ({
  team_id: team(l.year, l.team), week: l.week, player_id: l.player?.id ?? null, position: l.position, slot: null, is_starter: true,
  points: l.points, certainty: l.certainty, method: l.method, evidence: l.evidence,
  options: l.options?.map((o) => ({ player_id: o.player.id, name: o.player.name, points: o.points })) ?? null,
})));
await deleteWhere(db, "draft_pick", (q) => q.lte("year", 2017));
await insertAll(db, "draft_pick", drafts.map((d) => ({
  year: d.year, overall_pick: d.overall, round: d.round, pick_in_round: d.pick, team_id: team(d.year, d.team), player_id: d.player?.id ?? null,
})));
await deleteWhere(db, "final_roster", (q) => q.in("team_id", teamIds));
await insertAll(db, "final_roster", finals.map((f) => ({ team_id: team(f.year, f.team), player_id: f.player.id, slot: f.slot })));
console.log("Saved");
