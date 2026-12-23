import { describe, expect, it } from "vitest";
import { draftTeams, pickPoints, pointsNote, readDraft, sortPicks, type DraftRow } from "./draft";

const row = (overall_pick: number, values: Partial<DraftRow> = {}): DraftRow => ({
  overall_pick,
  round: 1,
  manager_id: 1,
  logo_path: null,
  player_id: overall_pick * 10,
  player_name: "Sam Runner",
  position: "RB",
  headshot_path: null,
  nfl_team: "DET",
  season_points: 100,
  finish: 5,
  ...values,
});
const unknown = { player_id: null, player_name: null, position: null, nfl_team: null, season_points: null, finish: null };

describe("readDraft", () => {
  it("keeps a pick nobody can name, without a player or points", () => {
    const [pick] = readDraft([row(229, { ...unknown, round: 17 })]);
    expect(pick).toMatchObject({ overall: 229, round: 17, player: null, points: null, finish: null });
  });

  it("tells a player with no stats from one who scored zero", () => {
    const [noStats, zero] = readDraft([
      row(1, { season_points: 0, finish: null }),
      row(2, { season_points: 0, finish: 178 }),
    ]);
    expect(noStats.points).toBeNull();
    expect(zero.points).toBe(0);
  });
});

describe("sortPicks", () => {
  const picks = readDraft([
    row(4, { season_points: -1.4, finish: 200 }),
    row(3, unknown),
    row(2, { season_points: 0, finish: null }),
    row(6, { season_points: 90 }),
    row(5, { season_points: 90 }),
    row(1, { season_points: 40 }),
  ]);
  const order = (sort: "pick" | "points") => sortPicks(picks, sort).map((pick) => pick.overall);

  it("sorts by pick order", () => expect(order("pick")).toEqual([1, 2, 3, 4, 5, 6]));

  it("sorts by points, with ties in pick order and picks without points last", () =>
    expect(order("points")).toEqual([5, 6, 1, 4, 2, 3]));
});

it("lists each team once, by the name shown", () => {
  const picks = readDraft([
    row(1, { manager_id: 7, logo_path: "/z.png" }),
    row(2, { manager_id: 3 }),
    row(3, { manager_id: 7, logo_path: "/z.png" }),
  ]);
  expect(draftTeams(picks, (id) => ({ 7: "Zoe", 3: "Ann" })[id] ?? "")).toEqual([
    { managerId: 3, name: "Ann", logoPath: null },
    { managerId: 7, name: "Zoe", logoPath: "/z.png" },
  ]);
});

describe("pickPoints", () => {
  const read = (values: Partial<DraftRow>) => pickPoints(readDraft([row(1, values)])[0], 17);

  it("words each case", () => {
    expect(read({ season_points: 363.5 })).toBe("363.5 points");
    expect(read({ season_points: 0, finish: 178 })).toBe("0.0 points");
    expect(read({ season_points: 0, finish: null })).toBe("No stats");
    expect(read(unknown)).toBe("The saved draft doesn't name this pick");
  });

  it("says nothing about stats before the season starts", () => {
    expect(pickPoints(readDraft([row(1, { season_points: 0, finish: null })])[0], 0)).toBeNull();
  });
});

describe("pointsNote", () => {
  it("names the weeks and whose points they are", () => {
    expect(pointsNote("complete", 16)).toBe(
      "Points are the player's full total for Weeks 1-16 by our scoring, including weeks on the bench or off the drafting team's roster. RB1 is the top running back over those weeks."
    );
  });
  it("says an unfinished season isn't over", () => {
    expect(pointsNote("playoffs", 15)).toMatch(/^The season isn't over\. Points are .* for Weeks 1-15 /);
    expect(pointsNote("regular_season", 1)).toMatch(/ for Week 1 /);
  });
  it("shows no points before the first week", () => {
    expect(pointsNote("upcoming", 0)).toBe("The season hasn't started, so there are no points yet.");
  });
});
