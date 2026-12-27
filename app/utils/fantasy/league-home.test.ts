import { describe, expect, it } from "vitest";
import {
  recordCards,
  sortStandings,
  standingSummary,
  winLossRecord,
  winPercentage,
  type LeagueRecord,
  type LeagueStanding,
} from "./league-home";

const standing = (values: Partial<LeagueStanding>): LeagueStanding => ({
  id: 1,
  name: "sam jones",
  is_active: true,
  total_games: 26,
  total_wins: 14,
  total_ties: 0,
  win_pct: 0.5385,
  playoff_games: 3,
  playoff_wins: 1,
  playoff_trips: 2,
  total_seasons: 2,
  points_vs_average: 3.07,
  high_point_weeks: 4,
  low_point_weeks: 1,
  transactions: 60,
  pickups_per_season: 28.5,
  trades: 1,
  title_years: [],
  toilet_bowl_years: [],
  finished_seasons: 1,
  adjusted_points_vs_average: 4.02,
  ...values,
});

const record = (values: Partial<LeagueRecord>): LeagueRecord =>
  ({
    record: "highest_score",
    place: 1,
    manager_id: 1,
    manager_name: "sam jones",
    value: 202.26,
    year: 2023,
    week: 17,
    points: 202.26,
    opponent_id: 2,
    opponent_name: "pat smith",
    opponent_points: 123.08,
    title_years: null,
    trades: null,
    total_seasons: null,
    scored_value: values.value ?? 202.26,
    league_average: 122.82,
    games: null,
    wins: null,
    ties: null,
    total_margin: null,
    ...values,
  }) as LeagueRecord;

const shortName = (id: number) => (id === 2 ? "Pat" : "Sam");

describe("win percentage and record", () => {
  it("drops the leading zero but keeps a perfect record", () => {
    expect(winPercentage(214, 120)).toBe(".561");
    expect(winPercentage(3, 3)).toBe("1.000");
    expect(winPercentage(4, 1, 2)).toBe(".500");
    expect(winPercentage(0, 0)).toBe("-");
  });

  it("adds ties only when there are some", () => {
    expect(winLossRecord(26, 14, 0)).toBe("14-12");
    expect(winLossRecord(26, 14, 2)).toBe("14-10-2");
  });
});

describe("sortStandings", () => {
  it("puts the most first and settles ties on win percentage", () => {
    const rows = [
      standing({ id: 1, win_pct: 0.4, title_years: [2015] }),
      standing({ id: 2, win_pct: 0.6 }),
      standing({ id: 3, win_pct: 0.5, title_years: [2011] }),
    ];
    expect(sortStandings(rows, "titles").map((row) => row.id)).toEqual([3, 1, 2]);
    expect(sortStandings(rows, "win-pct").map((row) => row.id)).toEqual([2, 3, 1]);
    expect(rows.map((row) => row.id)).toEqual([1, 2, 3]);
  });
});

describe("standingSummary", () => {
  it("shows the number being sorted by, and what it means", () => {
    const row = standing({ title_years: [2019] });
    expect(standingSummary(row, "win-pct")).toEqual({ value: ".538", detail: "14-12, 1 title" });
    expect(standingSummary(row, "titles")).toEqual({ value: "1", detail: "2019" });
    expect(standingSummary(row, "playoffs")).toEqual({ value: "2", detail: "1-2 in the playoffs" });
    expect(standingSummary(row, "points")).toEqual({
      value: "+3.1",
      detail: "Points a game vs league average",
    });
    expect(standingSummary(row, "pickups")).toEqual({ value: "28.5", detail: "Pickups a season" });
    expect(standingSummary(row, "trades")).toEqual({ value: "1", detail: "Trade" });
  });

  it("says so when there are no titles", () => {
    expect(standingSummary(standing({}), "titles").detail).toBe("None yet");
    expect(standingSummary(standing({}), "win-pct").detail).toBe("14-12, 0 titles");
  });
});

describe("adjusted standings", () => {
  const veteran = standing({ id: 1, win_pct: 0.4, title_years: [2011, 2012, 2022], total_seasons: 16, finished_seasons: 15 });
  const newer = standing({ id: 2, win_pct: 0.5, title_years: [2021, 2023], total_seasons: 8, finished_seasons: 7 });

  it("ranks by the rate instead of the total", () => {
    expect(sortStandings([newer, veteran], "titles").map((row) => row.id)).toEqual([1, 2]);
    expect(sortStandings([veteran, newer], "titles", "adjusted").map((row) => row.id)).toEqual([2, 1]);
  });

  it("counts titles in finished seasons, everything else in all of them", () => {
    expect(standingSummary(newer, "titles", "adjusted")).toEqual({ value: "0.29", detail: "A season. 2 in 7 finished" });
    expect(standingSummary(newer, "playoffs", "adjusted")).toEqual({ value: "0.25", detail: "A season. 2 in 8" });
  });

  it("says which season's points it uses", () => {
    expect(standingSummary(newer, "points", "adjusted", 2026)).toEqual({
      value: "+4.0",
      detail: "Points a game vs average, in 2026 points",
    });
  });

  it("leaves win % and pickups alone", () => {
    for (const sort of ["win-pct", "pickups"] as const) {
      expect(standingSummary(newer, sort, "adjusted")).toEqual(standingSummary(newer, sort));
    }
  });

  it("doesn't divide by zero for a manager in their first season", () => {
    expect(standingSummary(standing({ finished_seasons: 0 }), "titles", "adjusted").value).toBe("0.00");
  });
});

describe("recordCards", () => {
  it("keeps the page's order and sorts each card by place", () => {
    const cards = recordCards(
      [
        record({ record: "lowest_score", value: 33, year: 2011, week: 7 }),
        record({ place: 2, value: 200.66 }),
        record({ place: 1 }),
      ],
      "game",
      shortName
    );
    expect(cards.map((card) => card.title)).toEqual(["Highest scores", "Lowest scores"]);
    expect(cards[0].entries.map((entry) => entry.value)).toEqual(["202.26", "200.66"]);
    expect(cards[0].entries[0].detail).toBe("2023 Week 17, against Pat");
  });

  it("shows whole points for the seasons scored that way", () => {
    const [card] = recordCards(
      [record({ record: "best_score_in_loss", value: 140, year: 2014, opponent_points: 141 })],
      "game",
      shortName
    );
    expect(card.entries[0]).toMatchObject({ value: "140", valueNote: "lg avg 122.8", detail: "2014 Week 17, Pat scored 141" });
  });

  it("describes manager records", () => {
    const cards = recordCards(
      [
        record({ record: "most_titles", value: 2, title_years: [2021, 2023] }),
        record({ record: "most_pickups", value: 70.1, trades: 1, total_seasons: 8 }),
      ],
      "manager",
      shortName
    );
    expect(cards.map(({ title, entries }) => [title, entries[0].value, entries[0].detail])).toEqual([
      ["Most titles", "2", "2021, 2023"],
      ["Most pickups", "70.1", "1 trade in 8 seasons"],
    ]);
  });

  const margin = { games: 13, wins: 9, ties: 0, total_margin: 388.7, scored_value: 29.9, league_average: 89.42, week: undefined };

  it("shows a season's margin a game with its total, or the real margin under an adjusted one", () => {
    const row = record({ record: "best_season_margin", year: 2017, value: 29.9, ...margin });
    expect(recordCards([row], "margin", shortName)[0].entries[0]).toMatchObject({
      value: "+29.9", valueNote: "lg avg 89.4",
      detail: "2017, 9-4, +389 total",
    });
    expect(recordCards([{ ...row, value: 41.4889 }], "margin", shortName, "adjusted")[0].entries[0]).toMatchObject({
      value: "+41.5", valueNote: "+29.9 scored",
      detail: "2017, 9-4, lg avg 89.4",
    });
  });

  it("leaves the year out of a career, and keeps a minus sign", () => {
    const row = record({ record: "worst_career_margin", value: -7.71, ...margin, year: undefined, total_margin: -401, scored_value: -7.71 });
    expect(recordCards([row], "margin", shortName)[0].entries[0]).toMatchObject({
      value: "-7.7",
      detail: "9-4, -401 total",
    });
  });

  it("puts the real total under a manager record per season", () => {
    const row = record({ record: "most_titles", value: 0.2857, scored_value: 2, total_seasons: 7, title_years: [2021, 2023] });
    expect(recordCards([row], "manager", shortName, "adjusted")[0].entries[0]).toMatchObject({
      value: "0.29", valueNote: "2 total",
      detail: "2 in 7 finished seasons",
    });
  });
});
