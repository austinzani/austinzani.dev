import { describe, expect, it } from "vitest";
import { gamesFrom, highPointFrom, keepUndone, lineupFrom, moveCounts, seasonFrom, seedsFrom, sleeperIds, transactionFrom } from "./sleeper.mjs";

// The 2025 brackets, trimmed.
const winners = [
  { r: 1, m: 1, t1: 9, t2: 12, w: 12, l: 9 }, { r: 1, m: 2, t1: 2, t2: 5, w: 2, l: 5 }, { r: 1, m: 3, t1: 3, t2: 14, w: 3, l: 14 },
  { r: 2, m: 4, t1: 13, t2: 12, t2_from: { w: 1 }, w: 13, l: 12 },
  { r: 2, m: 5, t1: 2, t2: 3, t1_from: { w: 2 }, t2_from: { w: 3 }, w: 2, l: 3 },
  { r: 2, m: 6, t1: 5, t2: 14, t1_from: { l: 2 }, t2_from: { l: 3 }, w: 14, l: 5 },
  { r: 3, m: 7, p: 1, t1: 13, t2: 2, w: 2, l: 13 }, { r: 3, m: 8, p: 3, t1: 12, t2: 3, w: 3, l: 12 },
];
const losers = [
  { r: 1, m: 1, t1: 7, t2: 4, w: 4, l: 7 }, { r: 1, m: 2, t1: 10, t2: 1, w: 1, l: 10 },
  { r: 3, m: 7, p: 1, t1: 11, t2: 1, w: 11, l: 1 },
];
const context = { regularSeasonWeeks: 14, winners, losers, seeds: new Map([[13, 1], [2, 2], [12, 5], [11, 14], [1, 8], [5, 7], [14, 6]]) };
const side = (roster_id, matchup_id, points) => ({ roster_id, matchup_id, points });

describe("sleeperIds", () => {
  it("reads the setting and says when it is missing or incomplete", () => {
    expect(sleeperIds('{"managers": {"1": 18}, "leagues": {"2026": "9"}}')).toEqual({ managers: { 1: 18 }, leagues: { 2026: "9" } });
    expect(() => sleeperIds("")).toThrow("Set SLEEPER_IDS");
    expect(() => sleeperIds('{"managers": {}}')).toThrow("needs managers and leagues");
  });
});

describe("gamesFrom", () => {
  it("flags title games but not placement games", () => {
    const [title, placement] = gamesFrom(16, [side(13, 1, 150), side(12, 1, 99), side(5, 2, 131), side(14, 2, 175)], context);
    expect(title).toMatchObject({ is_playoffs: true, is_winners_bracket: true, winner: 13, home_seed: 1, away_seed: 5 });
    expect(placement).toMatchObject({ is_playoffs: true, is_winners_bracket: false, winner: 14 });
  });
  it("marks the Toilet Bowl final", () => {
    const [final] = gamesFrom(17, [side(1, 4, 110.58), side(11, 4, 82.92)], context);
    expect(final).toMatchObject({ is_playoffs: false, is_toilet_bowl: true, is_winners_bracket: true, winner: 1 });
  });
  it("records byes without an opponent and ties without a winner", () => {
    const [bye, tie] = gamesFrom(3, [side(1, null, 90), side(2, 7, 77), side(3, 7, 77)], context);
    expect(bye).toMatchObject({ is_bye_week: true, away: null, winner: null });
    expect(tie).toMatchObject({ is_bye_week: false, winner: null, is_playoffs: false, home_seed: null });
  });
});

describe("seasonFrom", () => {
  const league = (status, last) => ({ season: "2025", status, league_id: "1", roster_positions: ["QB", "DEF", "BN"], settings: { playoff_week_start: 15, playoff_teams: 7, last_scored_leg: last, reserve_slots: 1 } });
  it("names the champion and Toilet Bowl loser only once complete", () => {
    expect(seasonFrom(league("complete", 17), winners, losers)).toMatchObject({ status: "complete", champ_roster: 2, toilet_bowl_loser_roster: 11, total_weeks: 17 });
    expect(seasonFrom(league("post_season", 15), winners, losers)).toMatchObject({ status: "playoffs", champ_roster: null, toilet_bowl_loser_roster: null });
  });
  it("covers the rest of the year", () => {
    expect(seasonFrom(league("in_season", 6), [], [])).toMatchObject({ status: "regular_season", current_week: 6, roster_slots: ["QB", "DST", "BN", "IR"] });
    expect(seasonFrom(league("pre_draft", 0), [], [])).toMatchObject({ status: "upcoming", current_week: null });
  });
  it("keeps the waiver budget and trade deadline only when the league had them", () => {
    const withRules = (settings) => { const l = league("in_season", 6); return seasonFrom({ ...l, settings: { ...l.settings, ...settings } }, [], []); };
    expect(withRules({ waiver_type: 2, waiver_budget: 100, trade_deadline: 11 })).toMatchObject({ waiver_budget: 100, trade_deadline_week: 11 });
    expect(withRules({ waiver_type: 0, waiver_budget: 100, trade_deadline: 99 })).toMatchObject({ waiver_budget: null, trade_deadline_week: null });
  });
});

it("seeds bracket teams ahead of a better record that missed out", () => {
  const roster = (roster_id, wins, fpts) => ({ roster_id, settings: { wins, fpts } });
  const seeds = seedsFrom([roster(1, 9, 1500), roster(2, 8, 1400), roster(3, 7, 1700)], [{ t1: 1, t2: 3, r: 1 }]);
  expect([...seeds]).toEqual([[1, 1], [3, 2], [2, 3]]);
});

it("ignores byes when picking the high and low score", () => {
  const games = gamesFrom(2, [side(1, null, 5), side(2, 1, 101), side(3, 1, 88)], context);
  expect(highPointFrom(games)).toEqual({ high: { roster: 2, points: 101 }, low: { roster: 3, points: 88 } });
});

it("reads starters in slot order, skips empty slots, then lists the bench", () => {
  const lineup = lineupFrom({ starters: ["4046", "0", "SEA"], starters_points: [20.1, 0, 7], players: ["SEA", "99", "4046"], players_points: { 99: 3.3 } }, ["QB", "FLEX", "DEF", "BN"]);
  expect(lineup).toEqual([
    { sleeper_id: "4046", slot: "QB", is_starter: true, points: 20.1 },
    { sleeper_id: "SEA", slot: "DST", is_starter: true, points: 7 },
    { sleeper_id: "99", slot: "BN", is_starter: false, points: 3.3 },
  ]);
});

describe("transactions", () => {
  const trade = { transaction_id: "5", type: "trade", status: "complete", leg: 4, status_updated: 0, roster_ids: [1, 2], adds: { 10: 1, 11: 2 }, drops: { 10: 2, 11: 1 }, waiver_budget: [{ sender: 1, receiver: 2, amount: 15 }] };
  it("keeps both directions of a trade and any budget sent", () => {
    expect(transactionFrom(trade).items).toEqual([
      { sleeper_id: "10", faab: null, from: 2, to: 1 }, { sleeper_id: "11", faab: null, from: 1, to: 2 }, { sleeper_id: null, faab: 15, from: 1, to: 2 },
    ]);
  });
  it("counts completed moves only, and not the commissioner's", () => {
    const { trades, moves } = moveCounts([trade, { type: "waiver", status: "failed", roster_ids: [1] }, { type: "free_agent", status: "complete", roster_ids: [1] }, { type: "commissioner", status: "complete", roster_ids: [1] }]);
    expect([trades.get(2), moves.get(1)]).toEqual([1, 1]);
  });

  it("leaves a trade we marked undone out of the counts, and keeps the mark", () => {
    const swap = { transaction_id: "7", type: "trade", status: "complete", leg: 7, created: 1, roster_ids: [1, 2], adds: { 11: 2 }, drops: { 11: 1 } };
    const [first, second] = keepUndone([swap, { ...swap, transaction_id: "8" }], ["sleeper:7"]);
    expect([transactionFrom(first).status, transactionFrom(second).status]).toEqual(["undone", "complete"]);
    expect(moveCounts([first, second]).trades.get(1)).toBe(1);
  });
});
