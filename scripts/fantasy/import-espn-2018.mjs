#!/usr/bin/env node
// Loads 2018, the last ESPN season, from the saved API responses. Unlike
// 2011-17, ESPN still has its full rosters, draft and moves. Run it after
// import-espn.mjs. One-time, but safe to repeat: it replaces what it loaded.
//
//   node scripts/fantasy/import-espn-2018.mjs --from <raw folder> [--write] [--production]
import fs from "node:fs";
import path from "node:path";
import { check, connect, deleteWhere, insertAll, readAll } from "./lib/db.mjs";
import { playerFrom, rosterSlots, teamWeeksFrom, transactionFrom } from "./lib/espn.mjs";
import { NFL_PLAYERS_URL, SLEEPER, getJson, getText, parseCsv } from "./lib/fetch.mjs";
import { PlayerStore } from "./lib/player-store.mjs";
import { nflDirectory, sleeperDirectory } from "./lib/players.mjs";

const YEAR = 2018;
const argv = process.argv.slice(2);
if (!argv.includes("--from")) throw new Error("Pass --from <raw folder>");
const folder = argv[argv.indexOf("--from") + 1];
const { db, write } = connect(argv);
const load = (name) => JSON.parse(fs.readFileSync(path.join(folder, `${YEAR}-${name}.json`), "utf8"));
const inYear = (q) => q.eq("year", YEAR);

const league = load("league");
const [season] = await readAll(db, "season", "*", inYear, "year");
const [teams, games, nflCsv, dump] = await Promise.all([
  readAll(db, "team", "id,manager,team_name,transactions,trades", inYear),
  readAll(db, "game", "week,home_team,away_team,home_score,away_score", inYear, "week,home_team"),
  getText(NFL_PLAYERS_URL), getJson(`${SLEEPER}/players/nfl`),
]);
const teamWeeks = Array.from({ length: season.total_weeks }, (_, i) => teamWeeksFrom(i + 1, load(`b${i + 1}`).schedule)).flat();
const moves = Array.from({ length: 18 }, (_, week) => load(`txn${week}`).transactions ?? []).flat().map(transactionFrom).filter(Boolean);

// Find each ESPN team by its weekly scores, which must all agree.
const stored = new Map(games.flatMap((g) => [[`${g.home_team}:${g.week}`, g.home_score], [`${g.away_team}:${g.week}`, g.away_score]]));
const teamOf = new Map();
for (const [number, rows] of Map.groupBy(teamWeeks, (t) => t.team)) {
  const same = teams.filter((t) => rows.every((r) => Math.abs((stored.get(`${t.manager}:${r.week}`) ?? NaN) - r.score) < 0.011));
  if (same.length !== 1) throw new Error(`ESPN team ${number} matches ${same.length} stored teams`);
  teamOf.set(number, same[0]);
}
if (new Set(teamOf.values()).size !== teams.length) throw new Error("Some stored teams have no ESPN team");
const id = (number) => {
  if (number == null) return null;
  if (!teamOf.has(number)) throw new Error(`Unknown ESPN team ${number}`);
  return teamOf.get(number).id;
};

// Starters must add up to the score before anything is saved.
for (const t of teamWeeks) {
  const sum = t.entries.filter((e) => e.is_starter).reduce((n, e) => n + e.points, 0);
  if (!t.entries.length || Math.abs(sum - t.score) > 0.02) throw new Error(`Week ${t.week} ${teamOf.get(t.team).team_name}: starters ${sum.toFixed(2)}, score ${t.score}`);
}
// ESPN's season counters must agree with the moves.
for (const t of league.teams) {
  const mine = moves.filter((m) => m.status === "complete");
  const adds = mine.filter((m) => m.type !== "trade").flatMap((m) => m.items).filter((i) => i.to === t.id).length;
  const trades = mine.filter((m) => m.type === "trade" && m.items.some((i) => [i.from, i.to].includes(t.id))).length;
  const c = t.transactionCounter;
  if (adds !== c.acquisitions || trades !== c.trades) throw new Error(`${t.name}: ${adds} pickups and ${trades} trades, ESPN counted ${c.acquisitions} and ${c.trades}`);
}

const nfl = nflDirectory(parseCsv(nflCsv));
const players = await PlayerStore.load(db, nfl, sleeperDirectory(dump));
const finals = load("final").teams.flatMap((t) => t.roster.entries.map((e) => ({ team: t.id, slot: rosterSlots({ rosterSettings: { lineupSlotCounts: { [e.lineupSlotId]: 1 } } })[0], player: playerFrom(e.playerPoolEntry) })));
const seen = new Map([...teamWeeks.flatMap((t) => t.entries), ...finals].map((e) => [e.player.espn_id, e.player]));
const fromNfl = new Map(nfl.filter((p) => p.espn_id).map((p) => [p.espn_id, p]));
const cache = new Map();
const player = (espnId) => {
  if (cache.has(espnId)) return cache.get(espnId);
  const known = players.index.espn_id.get(espnId);
  const p = seen.get(espnId) ?? fromNfl.get(espnId);
  if (!known && !p) throw new Error(`ESPN player ${espnId} has no name`);
  const row = known ?? players.fromEspn({ espn_id: espnId, gsis_id: p.gsis_id, name: p.name, position: p.position });
  cache.set(espnId, row);
  return row;
};
const picks = league.draftDetail.picks;
for (const espnId of [...seen.keys(), ...picks.map((p) => p.playerId), ...moves.flatMap((m) => m.items.map((i) => i.espn_id))]) player(espnId);

console.log({
  teams: teamOf.size, team_weeks: teamWeeks.length, lineup_entries: teamWeeks.reduce((n, t) => n + t.entries.length, 0),
  draft_picks: picks.length, final_roster: finals.length, transactions: moves.length,
  new_players: players.added.length, to_review: players.reviews.map((r) => r.name),
});
if (!write) process.exit(0);

await players.save(db);
check("season", await db.from("season").update({ roster_slots: rosterSlots(league.settings), platform_league_id: String(league.id) }).eq("year", YEAR));
const firstRound = new Map(picks.filter((p) => p.roundId === 1).map((p) => [p.teamId, p.roundPickNumber]));
for (const [number, t] of teamOf)
  check("team", await db.from("team").update({ platform_team_id: number, draft_position: firstRound.get(number) ?? null }).eq("id", t.id));

const teamIds = teams.map((t) => t.id);
await deleteWhere(db, "lineup_entry", (q) => q.in("team_id", teamIds));
await insertAll(db, "lineup_entry", teamWeeks.flatMap((t) => t.entries.map((e) => ({
  team_id: id(t.team), week: t.week, player_id: player(e.player.espn_id).id, position: e.player.position,
  slot: e.slot, is_starter: e.is_starter, points: e.points, certainty: "confirmed",
}))));
await deleteWhere(db, "draft_pick", inYear);
await insertAll(db, "draft_pick", picks.map((p) => ({
  year: YEAR, overall_pick: p.overallPickNumber, round: p.roundId, pick_in_round: p.roundPickNumber, team_id: id(p.teamId), player_id: player(p.playerId).id,
})));
await deleteWhere(db, "final_roster", (q) => q.in("team_id", teamIds));
await insertAll(db, "final_roster", finals.map((f) => ({ team_id: id(f.team), player_id: player(f.player.espn_id).id, slot: f.slot })));
await deleteWhere(db, "transaction", inYear);
const saved = await insertAll(db, "transaction", moves.map(({ items, ...m }) => ({ year: YEAR, ...m })), "id,source_id");
const idBySource = new Map(saved.map((r) => [r.source_id, r.id]));
await insertAll(db, "transaction_item", moves.flatMap((m) => m.items.map((i) => ({
  transaction_id: idBySource.get(m.source_id), player_id: player(i.espn_id).id, faab: null, from_team_id: id(i.from), to_team_id: id(i.to),
}))));
console.log("Saved");
