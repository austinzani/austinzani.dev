import { describe, expect, it } from "vitest";
import {
  acquiredText,
  careerSeasons,
  managerTotals,
  nflTeamPlace,
  ownersText,
  playerFacts,
  searchText,
  startedByText,
  stintText,
  type CareerRow,
} from "./player-page";

const row = (values: Partial<CareerRow>): CareerRow => ({
  year: 2024, position: "QB", nfl_team: "LAR", season_games: 16, season_points: 0, finish: 18, full_rosters_known: true,
  team_id: null, manager_id: null, manager_name: null, team_name: null, logo_path: null, weeks: null, starts: null,
  start_points: null, inferred_starts: null, best_start: null, bench_weeks: null, bench_points: null, acquired_by: null,
  acquired_week: null, draft_round: null, draft_pick: null, from_manager_id: null, from_manager_name: null,
  waiver_bid: null, season_start_points: 0, season_bench_points: 0, season_no_team_points: 0, season_unstarted_points: 0,
  ...values,
});
const held = (manager_id: number, weeks: number[], starts: number, start_points: number, values: Partial<CareerRow> = {}) =>
  row({ manager_id, weeks, starts, start_points, ...values });
const name = (id: number) => ["", "Ann", "Ben", "Cat", "Dee"][id];

const shared = { season_points: 214.58, season_start_points: 34.38, season_bench_points: 86.94, season_no_team_points: 93.26 };
const rows = [
  held(2, [4], 1, 15, {
    year: 2013, full_rosters_known: false, season_points: 255, finish: 7, acquired_by: "draft", draft_round: 8,
    season_start_points: 15, season_bench_points: null, season_no_team_points: null, season_unstarted_points: 240,
  }),
  held(1, [1, 9, 10, 14, 15], 0, 0, { ...shared, acquired_by: "draft", draft_round: 13 }),
  held(2, [12], 1, 19.22, { ...shared, acquired_by: "waiver", waiver_bid: 12 }),
  held(3, [13], 0, 0, { ...shared, acquired_by: "free_agent" }),
  held(4, [16, 17], 2, 15.16, { ...shared, acquired_by: "trade", from_manager_id: 3 }),
];

describe("careerSeasons", () => {
  const [season2024, season2013] = careerSeasons(rows);

  it("adds up to the season total without counting it once per manager", () => {
    expect(season2024.points).toBe(214.58);
    expect(season2024.stints.map((stint) => stint.points)).toEqual([0, 19.22, 0, 15.16]);
    expect(season2024.leftovers).toEqual([
      { label: "On the bench", points: 86.94 },
      { label: "Not on a team", points: 93.26 },
    ]);
  });

  it("doesn't tell bench from no team before full rosters were saved", () => {
    expect(season2013.leftovers).toEqual([{ label: "Not started, or not on a team", points: 240 }]);
  });

  it("has no managers for a season nobody had the player", () => {
    expect(careerSeasons([row({ season_no_team_points: 40, season_points: 40 })])[0].stints).toEqual([]);
  });
});

describe("a season's text", () => {
  const [season2024, season2013] = careerSeasons(rows);

  it("says who had the player", () => {
    expect(ownersText(season2024, name)).toEqual({ title: "4 managers", detail: "Ann, Ben, Cat, Dee" });
    expect(ownersText(season2013, name)).toEqual({ title: null, detail: "15.0 in 1 start" });
  });

  it("only says then when one manager came after the other", () => {
    const two = (first: number[], second: number[]) =>
      ownersText(careerSeasons([held(1, first, 1, 1), held(2, second, 1, 1)])[0], name).detail;
    expect(two([1, 2], [3, 4])).toBe("Ann, then Ben");
    expect(two([3, 7], [6])).toBe("Ann and Ben");
  });

  it("doesn't claim nobody had the player when rosters weren't saved", () => {
    expect(ownersText(careerSeasons([row({})])[0], name).title).toBe("Not on a team");
    expect(ownersText(careerSeasons([row({ year: 2013, full_rosters_known: false })])[0], name).title).toBe("No known starts");
  });

  it("reads weeks as weeks started before 2018", () => {
    expect(stintText(season2013.stints[0], false)).toBe("Started week 4, 1 start");
    expect(stintText(season2024.stints[0], true)).toBe("Weeks 1, 9-10, 14-15, 0 starts");
    expect(stintText({ ...season2013.stints[0], starts: 3, inferredStarts: 1 }, false)).toBe("Started week 4, 3 starts, 1 inferred");
  });

  it("says how each manager got the player", () => {
    expect(season2024.stints.map((stint) => acquiredText(stint, name))).toEqual([
      "Drafted in round 13", "Picked up", "Picked up", "Trade with Cat",
    ]);
    expect(acquiredText({ ...season2024.stints[0], acquiredBy: null }, name)).toBeNull();
  });
});

describe("career totals", () => {
  it("adds up each manager's starts and leaves out managers who never started the player", () => {
    expect(managerTotals(careerSeasons(rows))).toEqual([
      { id: 2, seasons: 2, starts: 2, points: 34.22 },
      { id: 4, seasons: 1, starts: 2, points: 15.16 },
    ]);
  });

  it("sums up the career", () => {
    const facts = playerFacts(careerSeasons(rows), "QB", { points: 19.22, managerId: 2, year: 2024, week: 12 }, name);
    expect(facts.map(({ value, detail }) => [value, detail])).toEqual([
      ["49.4", "Points in 4 starts since 2013"],
      ["QB7", "2013"],
      ["255.0", "Ben, 2013"],
      ["19.2", "Ben, 2024 Week 12"],
    ]);
  });

  it("reads properly for a player nobody ever started", () => {
    const facts = playerFacts(careerSeasons([row({ finish: null, season_games: null })]), "QB", null, name);
    expect(facts.map(({ value, detail }) => [value, detail])).toEqual([
      ["0.0", "Never started"], ["None", "No stats in league weeks"], ["None", "No stats in league weeks"], ["None", "Never started"],
    ]);
  });

  it("doesn't say never started when a start could be missing", () => {
    const seasons = careerSeasons([row({ year: 2011, full_rosters_known: false })]);
    expect(playerFacts(seasons, "QB", null, name)[0].detail).toBe("No known starts");
    expect(playerFacts([], "QB", null, name)[3].detail).toBe("No known starts");
  });

  it("counts who started the player", () => {
    expect(startedByText(0, "QB")).toBe("No manager is known to have started him.");
    expect(startedByText(1, "QB")).toBe("1 manager has started him.");
    expect(startedByText(6, "DST")).toBe("6 managers have started them.");
  });
});

describe("nflTeamPlace", () => {
  it("names the city, and the city of the time for teams that moved", () => {
    expect(nflTeamPlace("WAS", 2025)).toBe("Washington");
    expect(nflTeamPlace("SF", 2025)).toBe("San Francisco");
    expect(nflTeamPlace("NYJ", 2025)).toBe("New York Jets");
    expect(nflTeamPlace("LAR", 2015)).toBe("St. Louis");
    expect(nflTeamPlace("LAR", 2016)).toBe("Los Angeles Rams");
    expect(nflTeamPlace("LAC", 2016)).toBe("San Diego");
    expect(nflTeamPlace("LV", 2019)).toBe("Oakland");
    expect(nflTeamPlace(null, 2019)).toBeNull();
  });
});

describe("searchText", () => {
  it("drops accents, since names are stored without them", () => {
    expect(searchText("  José ")).toBe("Jose");
  });
  it("offers the name without a suffix as a second try", () => {
    expect(searchText("Patrick Mahomes II", true)).toBe("Patrick Mahomes");
    expect(searchText("Kyle Pitts Sr.", true)).toBe("Kyle Pitts");
    expect(searchText("Jr", true)).toBe("Jr");
  });
});
