import { describe, expect, it } from "vitest";
import { bidsNote, commissionerMovesFrom, moveCounts, pickupsNote, readAllTrades, readBids, readTrades, startsText, summarizeTrade, tradesNote, tradeText, type BidRow, type TradeRow } from "./moves";

const row = (values: Partial<TradeRow>): TradeRow => ({
  transaction_id: 1,
  week: 3,
  occurred_at: "2025-09-16T12:00:00+00:00", during_week: null,
  from_manager_id: 1,
  to_manager_id: 2,
  player_id: 10,
  player_name: "Sam Runner",
  position: "RB",
  headshot_path: null,
  nfl_team: "DET",
  faab: null,
  season_points: 120.5,
  finish: 20,
  start_points_after: 44,
  start_weeks_after: [4, 5, 7],
  ...values,
});
const money = (faab: number, from: number, to: number) =>
  row({ player_id: null, player_name: null, position: null, faab, from_manager_id: from, to_manager_id: to, season_points: null, finish: null, start_points_after: null, start_weeks_after: null });
const names: Record<number, string> = { 1: "Aaron", 2: "Derek", 3: "Zoe" };
const name = (id: number) => names[id];

const season = { year: 2025, totalWeeks: 17 };

const summary = (rows: TradeRow[]) =>
  readTrades(rows, season, name).map(({ when, sides }) => ({
    when,
    sides: sides.map(({ managerId, got, dropped }) => [
      name(managerId),
      got.map((item) => `${item.kind === "money" ? `$${item.amount}` : item.player.name} from ${item.fromId && name(item.fromId)}`),
      dropped,
    ]),
  }));

describe("readTrades", () => {
  it("gives each side only what it received, players and money", () => {
    const rows = [row({}), row({ player_id: 11, player_name: "Al Catcher", from_manager_id: 2, to_manager_id: 1 }), money(30, 1, 2)];
    expect(summary(rows)).toEqual([
      { when: "Before Week 3", sides: [["Aaron", ["Al Catcher from Derek"], []], ["Derek", ["Sam Runner from Aaron", "$30 from Aaron"], []]] },
    ]);
  });

  it("reads three teams, each with its own haul", () => {
    const rows = [row({}), row({ player_id: 11, player_name: "B", from_manager_id: 2, to_manager_id: 3 }), money(5, 3, 1)];
    expect(summary(rows)[0].sides).toEqual([
      ["Aaron", ["$5 from Zoe"], []],
      ["Derek", ["Sam Runner from Aaron"], []],
      ["Zoe", ["B from Derek"], []],
    ]);
  });

  it("keeps a side that got nothing, and a player dropped to make room", () => {
    const rows = [row({}), row({ player_id: 12, player_name: "Cut Guy", from_manager_id: 2, to_manager_id: null })];
    expect(summary(rows)[0].sides).toEqual([["Aaron", [], []], ["Derek", ["Sam Runner from Aaron"], ["Cut Guy"]]]);
  });

  it("puts trades in the order they happened, whatever week they're filed under", () => {
    const rows = [
      row({ transaction_id: 3, week: 4, occurred_at: "2025-10-04T06:00:00+00:00", start_weeks_after: [5] }),
      row({ transaction_id: 2, week: 5, occurred_at: "2025-10-02T23:00:00+00:00", start_weeks_after: [5] }),
      row({ transaction_id: 1, week: 3, occurred_at: "2025-09-25T06:12:12+00:00" }),
    ];
    expect(readTrades(rows, season, name).map((trade) => [trade.id, trade.when])).toEqual([
      [1, "Before Week 4"],
      [2, "Before Week 5"],
      [3, "Before Week 5"],
    ]);
  });

  it("says only the filed week when a trade has no time", () => {
    expect(readTrades([row({ occurred_at: null })], season, name)[0].when).toBe("Filed in Week 3");
  });
});

describe("summarizeTrade", () => {
  const swap = [row({}), row({ player_id: 11, player_name: "Al Catcher", from_manager_id: 2, to_manager_id: 1, start_points_after: 60.5 })];
  const summarize = (rows: TradeRow[], id: number) => summarizeTrade(readTrades(rows, season, name)[0], 2025, id);

  it("subtracts what the players given up scored for the other team", () => {
    expect(summarize(swap, 1)).toMatchObject({ withIds: [2], got: ["Al Catcher"], gave: ["Sam Runner"], net: 16.5 });
    expect(summarize(swap, 2).net).toBe(-16.5);
  });

  it("has no number when waiver money was part of it", () => {
    expect(summarize([...swap, money(5, 1, 2)], 1)).toMatchObject({ gave: ["Sam Runner", "$5"], net: null });
  });

  it("counts only this manager's part of a three-team trade", () => {
    const rows = [row({}), row({ player_id: 11, player_name: "B", from_manager_id: 2, to_manager_id: 3 }), row({ player_id: 12, player_name: "C", from_manager_id: 3, to_manager_id: 1, start_points_after: 10 })];
    expect(summarize(rows, 1)).toMatchObject({ withIds: [2, 3], got: ["C"], gave: ["Sam Runner"], net: -34 });
  });

  it("reads as three short lines", () => {
    expect(tradeText(summarize([row({})], 1), name)).toEqual({
      label: "2025, before Week 3", title: "With Derek", got: "Got nothing", gave: "Gave Sam Runner",
    });
  });
});

describe("readAllTrades", () => {
  it("puts the newest first across seasons", () => {
    const rows = [
      { ...row({ transaction_id: 1, occurred_at: "2024-09-17T12:00:00+00:00" }), year: 2024 },
      { ...row({ transaction_id: 2 }), year: 2025 },
      { ...row({ transaction_id: 3, occurred_at: "2025-10-20T12:00:00+00:00" }), year: 2025 },
    ];
    expect(readAllTrades(rows, new Map([[2025, 17]]), name).map((trade) => [trade.id, trade.year])).toEqual([[3, 2025], [2, 2025], [1, 2024]]);
  });
});

describe("readBids", () => {
  it("labels a Wednesday claim by the week it was for", () => {
    const bid: BidRow = {
      transaction_id: 1, week: 5, occurred_at: "2025-10-08T07:06:15+00:00", during_week: null, bid: 8, manager_id: 1, manager_name: "aaron", player_id: 10,
      player_name: "Sam Runner", position: "RB", headshot_path: null, nfl_team: null, season_points: 9, finish: 80, starts_after: 1,
      start_points_after: 4, start_weeks_after: [6],
    };
    expect(readBids([bid], season)[0].when).toBe("Before Week 6");
  });
});

describe("startsText", () => {
  it("says whose points and which weeks", () => {
    expect(startsText({ points: 44, weeks: [4, 5, 7] }, "Derek")).toBe("44.0 for Derek, Weeks 4-5, 7");
    expect(startsText({ points: 0, weeks: [4] }, "Derek")).toBe("0.0 for Derek, Week 4");
    expect(startsText({ points: 0, weeks: [] }, "Derek")).toBe("No starts for Derek");
  });
});

describe("moveCounts", () => {
  it("splits moves that added a player from drops with no pickup", () => {
    expect(moveCounts({ waivers: 114, freeAgents: 226, failed: 105, commissioner: 0, pickups: 323, paidClaims: 68 })).toEqual({
      drops: 17, freeClaims: 46, failed: 105, commissioner: 0,
    });
  });
});

describe("notes", () => {
  it("says what pickups leave out, and skips what didn't happen", () => {
    expect(pickupsNote({ drops: 17, failed: 105, commissioner: 0, freeClaims: 46 })).toBe(
      "Waiver claims and free agents added. Not counted: 17 drops with no pickup and 105 waiver claims that failed."
    );
    expect(pickupsNote({ drops: 0, failed: 1, commissioner: 2, freeClaims: 0 })).toBe(
      "Waiver claims and free agents added. Not counted: 1 waiver claim that failed and 2 moves the commissioner made during the season."
    );
    expect(pickupsNote({ drops: 0, failed: 0, commissioner: 0, freeClaims: 0 })).toBe("Waiver claims and free agents added.");
    expect(pickupsNote(null)).toBe("Players added in the season, from ESPN's saved totals.");
  });

  it("explains the budget, winning $0 bids, and seasons without bids", () => {
    expect(bidsNote({ year: 2025, budget: 100, isOver: true, movesKnown: true, freeClaims: 46 })).toMatch(
      /^Each team had \$100 for the season\. 46 claims won with a \$0 bid\./
    );
    expect(bidsNote({ year: 2026, budget: 100, isOver: false, movesKnown: true, freeClaims: 1 })).toMatch(
      /^Each team gets \$100 for the season\. 1 claim won with a \$0 bid\./
    );
    expect(bidsNote({ year: 2016, budget: 100, isOver: true, movesKnown: false, freeClaims: 0 })).toBe(
      "Each team had $100 to bid with in 2016, but the bids weren't saved."
    );
    expect(bidsNote({ year: 2013, budget: null, isOver: true, movesKnown: false, freeClaims: 0 })).toBe(
      "There were no bids in 2013. Claims went by waiver order."
    );
  });

  it("doesn't call a running season full", () => {
    expect(tradesNote(true, 17)).toMatch(/^Position finish and points cover the full season\./);
    expect(tradesNote(false, 15)).toMatch(/^The season isn't over\. Position finish and points cover Weeks 1-15 so far\./);
  });
});

describe("commissionerMovesFrom", () => {
  it("leaves out the 2020 draft, typed in on September 6", () => {
    expect(Date.parse(commissionerMovesFrom(2020))).toBeGreaterThan(Date.parse("2020-09-07T00:00:00Z"));
    expect(Date.parse(commissionerMovesFrom(2020))).toBeLessThan(Date.parse("2020-09-13T00:00:00Z"));
  });
});
