import { describe, expect, it } from "vitest";
import type { Bid, Received, Trade } from "~/utils/fantasy/moves";
import type { CareerSeason } from "~/utils/fantasy/player-page";
import { lastName, managerLines, moveHighlights, starterSeasons } from "./fantasy-highlights";

const names: Record<number, string> = { 1: "Alex", 2: "Derek", 3: "Mickey" };
const shortName = (id: number) => names[id];
const moved = (name: string, points: number) => ({
  player: { id: 1, name, position: "RB", headshotPath: null, nflTeam: null },
  points: null,
  finish: null,
  startsAfter: { points, weeks: [] },
});
const got = (name: string, points: number): Received => ({ kind: "player", fromId: null, ...moved(name, points) });
const trade = (id: number, ...sides: [number, Received[]][]): Trade => ({
  id,
  when: "Before Week 6",
  sides: sides.map(([managerId, items]) => ({ managerId, got: items, dropped: [] })),
});
const bid = (id: number, name: string, amount: number, points: number): Bid => ({ id, amount, when: "Before Week 4", managerId: 3, ...moved(name, points) });

describe("lastName", () => {
  it("keeps suffixes, two-part names and defenses", () => {
    expect(lastName("Christian McCaffrey", "RB")).toBe("McCaffrey");
    expect(lastName("Amon-Ra St. Brown", "WR")).toBe("St. Brown");
    expect(lastName("Eagles D/ST", "DST")).toBe("Eagles D/ST");
    expect(lastName("Madonna")).toBe("Madonna");
  });
});

describe("starterSeasons", () => {
  const season = (year: number, finish: number | null, starts: number) =>
    ({ year, finish, startPoints: starts * 10, stints: [{ managerId: 1, starts }, { managerId: 2, starts: 0 }] }) as CareerSeason;
  it("fills the years between starts, and leaves out benches and an unfinished No. 1", () => {
    expect(starterSeasons([season(2026, 1, 2), season(2025, 9, 0), season(2024, 1, 3), season(2023, 5, 0)], [2026])).toEqual([
      { year: 2024, points: 30, managerIds: [1], isTop: true },
      { year: 2025, points: null, managerIds: [], isTop: false },
      { year: 2026, points: 20, managerIds: [1], isTop: false },
    ]);
    expect(starterSeasons([season(2025, 9, 0)], [])).toEqual([]);
  });
});

it("managerLines shows two names at most", () => {
  expect(managerLines(["Elias", "Aaron"])).toEqual(["Elias", "Aaron"]);
  expect(managerLines(["Elias", "Aaron", "Matt"])).toEqual(["Elias", "+2 more"]);
});

describe("moveHighlights", () => {
  it("tells the biggest trade from the side that got more", () => {
    const small = trade(1, [1, [got("A One", 5)]], [2, [got("B Two", 6)]]);
    const big = trade(2, [2, [got("Todd Gurley", 151.4), { kind: "money", fromId: 1, amount: 30 }]], [1, [got("Stefon Diggs", 173.6), got("Saquon Barkley", 175.3)]]);
    const [row] = moveHighlights([small, big], [], shortName);
    expect(row).toMatchObject({ title: "Barkley and Diggs", detail: "Derek to Alex, for Gurley and $30" });
    expect(row.value.amount).toBeCloseTo(348.9);
  });
  it("names no single partner in a three-team trade", () => {
    const [row] = moveHighlights([trade(1, [1, [got("A One", 5)]], [2, []], [3, [got("B Two", 1)]])], [], shortName);
    expect(row.title).toBe("A One");
    expect(row.detail).toBe("To Alex in a 3-team trade");
  });
  it("breaks a tied top bid by points, and doesn't repeat it as the best pickup", () => {
    const bids = [bid(1, "Darren Waller", 100, 45.5), bid(2, "Tyjae Spears", 100, 91.6)];
    expect(moveHighlights([], bids, shortName).map((row) => [row.label, row.title])).toEqual([["Biggest bid", "Tyjae Spears"]]);
    expect(moveHighlights([], [...bids, bid(3, "Kenny Gainwell", 6, 191.8)], shortName)[1]).toMatchObject({
      title: "Kenny Gainwell",
      detail: "Mickey, before Week 4, for $6",
    });
  });
  it("is empty without saved moves", () => expect(moveHighlights([], [], shortName)).toEqual([]));
});
