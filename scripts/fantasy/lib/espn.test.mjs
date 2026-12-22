import { describe, expect, it } from "vitest";
import { rosterSlots, teamWeeksFrom, transactionFrom } from "./espn.mjs";

const entry = (id, lineupSlotId, points, defaultPositionId = 2) => ({
  lineupSlotId, playerPoolEntry: { appliedStatTotal: points, player: { id, fullName: `Player ${id}`, defaultPositionId } },
});
const move = (over) => ({
  id: "abc", type: "WAIVER", status: "EXECUTED", bidAmount: 5, scoringPeriodId: 3, proposedDate: 0,
  items: [{ type: "ADD", playerId: 1, fromTeamId: -1, toTeamId: 4 }, { type: "DROP", playerId: 2, fromTeamId: 4, toTeamId: -1 }], ...over,
});

describe("teamWeeksFrom", () => {
  const schedule = [
    { matchupPeriodId: 3, home: { teamId: 1, totalPoints: 10.000001, rosterForCurrentScoringPeriod: { entries: [entry(1, 23, 10), entry(2, 20, 4), entry(3, 21, 0)] } } },
    { matchupPeriodId: 4, home: { teamId: 2, totalPoints: 1 } },
  ];
  it("keeps only that week, and handles a bye", () => {
    expect(teamWeeksFrom(3, schedule).map((t) => [t.team, t.score])).toEqual([[1, 10]]);
  });
  it("counts bench and injured reserve as not starting", () => {
    expect(teamWeeksFrom(3, schedule)[0].entries.map((e) => [e.slot, e.is_starter])).toEqual([["FLEX", true], ["BN", false], ["BN", false]]);
  });
  it("stops on a slot it doesn't know", () => {
    expect(() => teamWeeksFrom(1, [{ matchupPeriodId: 1, home: { teamId: 1, totalPoints: 0, rosterForCurrentScoringPeriod: { entries: [entry(1, 99, 0)] } } }])).toThrow(/slot 99/);
  });
});

describe("transactionFrom", () => {
  it("reads a waiver claim", () => {
    expect(transactionFrom(move())).toMatchObject({ type: "waiver", status: "complete", bid: 5, week: 3, source_id: "espn:abc",
      items: [{ espn_id: 1, from: null, to: 4 }, { espn_id: 2, from: 4, to: null }] });
  });
  it("keeps claims that lost", () => {
    expect(transactionFrom(move({ status: "FAILED_MATCHUPACQUISITIONLIMIT" })).status).toBe("failed");
  });
  it("has no bid on a free agent", () => {
    expect(transactionFrom(move({ type: "FREEAGENT" }))).toMatchObject({ type: "free_agent", bid: null });
  });
  it("counts a trade once, when it goes through", () => {
    const items = [{ type: "TRADE", playerId: 1, fromTeamId: 3, toTeamId: 4 }];
    expect(transactionFrom(move({ type: "TRADE_UPHOLD", items }))).toMatchObject({ type: "trade", items: [{ from: 3, to: 4 }] });
    for (const type of ["TRADE_PROPOSAL", "TRADE_ACCEPT"]) expect(transactionFrom(move({ type, status: "PENDING", items }))).toBeNull();
  });
  it("skips withdrawn claims, draft picks and lineup changes", () => {
    expect(transactionFrom(move({ status: "PENDING" }))).toBeNull();
    expect(transactionFrom(move({ type: "DRAFT", status: "PENDING" }))).toBeNull();
    expect(transactionFrom(move({ items: [{ type: "LINEUP", playerId: 1, fromTeamId: 4, toTeamId: 4 }] }))).toBeNull();
  });
});

it("lists roster slots in lineup order", () => {
  expect(rosterSlots({ rosterSettings: { lineupSlotCounts: { 0: 1, 2: 2, 20: 1, 21: 1, 23: 1, 16: 1, 3: 0 } } })).toEqual(["QB", "RB", "RB", "FLEX", "DST", "BN", "IR"]);
});
