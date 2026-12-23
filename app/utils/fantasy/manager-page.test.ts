import { describe, expect, it } from "vitest";
import {
  bestFinish,
  managerEyebrow,
  managerSeasons,
  opponentRecords,
  sortOpponents,
  winPercent,
  type ManagerGame,
} from "./manager-page";

type SeasonRow = Parameters<typeof managerSeasons>[0][number];
type TeamRow = Parameters<typeof bestFinish>[0][number];

const row = (year: number, values: Partial<SeasonRow> = {}): SeasonRow => ({
  year,
  team_name: `Team ${year} `,
  logo_path: null as unknown as string,
  status: "complete",
  total_games: 14,
  total_wins: 9,
  total_ties: 0,
  playoff_games: 0,
  playoff_wins: 0,
  total_points_for: 1400,
  total_points_against: 1300,
  high_point_weeks: 1,
  low_point_weeks: 0,
  ...values,
});

const team = (year: number, values: Partial<TeamRow> = {}): TeamRow => ({
  year,
  points_per_game: 100,
  league_points_per_game: 98.5,
  playoff_result: "missed_playoffs",
  place: null,
  is_toilet_bowl_loser: false,
  ...values,
});

const game = (opponent: number | null, result: "W" | "L" | "T", values: Partial<ManagerGame> = {}): ManagerGame => ({
  year: 2026,
  opponent_id: opponent,
  points_for: 100,
  won: result === "W",
  tied: result === "T",
  is_regular_season: true,
  is_playoff_game: false,
  is_bye_week: false,
  is_toilet_bowl: false,
  ...values,
});
const playoffWin = game(2, "W", { is_regular_season: false, is_playoff_game: true });
const bye = game(null, "L", { is_regular_season: false, is_bye_week: true });

const resultOf = (seasonValues: Partial<SeasonRow>, teamValues: Partial<TeamRow>, games: ManagerGame[] = []) =>
  managerSeasons([row(2026, seasonValues)], [team(2026, teamValues)], games)[0].result;

describe("managerSeasons", () => {
  it("puts the newest first and compares scoring with that season's average", () => {
    const seasons = managerSeasons([row(2011), row(2012)], [team(2011), team(2012, { points_per_game: 90 })], []);
    expect(seasons.map(({ year, vsAverage }) => [year, vsAverage])).toEqual([[2012, -8.5], [2011, 1.5]]);
    expect(seasons[0].teamName).toBe("Team 2012");
  });

  it("says how a finished season ended", () => {
    expect(resultOf({}, { playoff_result: "champion", place: 1 })).toBe("Champion");
    expect(resultOf({}, { playoff_result: "lost_final", place: 2 })).toBe("Lost the final");
    expect(resultOf({ playoff_games: 2, playoff_wins: 1 }, { playoff_result: "lost_semifinal" })).toBe("Playoffs, 1-1");
    expect(resultOf({}, {})).toBe("Missed the playoffs");
    expect(resultOf({}, { is_toilet_bowl_loser: true })).toBe("Toilet Bowl loser");
  });

  it("names the round a team has reached, counting a bye", () => {
    const playing = { playoff_result: "still_playing" };
    expect(resultOf({ status: "playoffs" }, playing)).toBe("Still in the playoffs");
    expect(resultOf({ status: "playoffs" }, playing, [playoffWin])).toBe("In the semifinals");
    expect(resultOf({ status: "playoffs" }, playing, [bye])).toBe("In the semifinals");
    expect(resultOf({ status: "playoffs" }, playing, [bye, playoffWin])).toBe("In the final");
    expect(resultOf({ status: "playoffs" }, playing, [{ ...playoffWin, year: 2025 }])).toBe("Still in the playoffs");
  });

  it("claims nothing before the playoffs", () => {
    expect(resultOf({ status: "regular_season" }, { playoff_result: null })).toBe("Season in progress");
    expect(resultOf({ status: "upcoming" }, { playoff_result: null })).toBe("Not started yet");
  });
});

describe("bestFinish", () => {
  it("lists every year of the best place, and no other", () => {
    const seasons = [
      team(2019, { place: 2, playoff_result: "lost_final" }),
      team(2018, { place: 3, playoff_result: "lost_semifinal" }),
      team(2016, { place: 2, playoff_result: "lost_final" }),
    ];
    expect(bestFinish(seasons)).toEqual({ value: "2nd", detail: "Lost the 2016 and 2019 finals" });
    expect(bestFinish(seasons.slice(1, 2))).toEqual({ value: "3rd", detail: "In 2018" });
    expect(bestFinish([team(2017, { place: 1 })])).toEqual({ value: "1st", detail: "Won the 2017 title" });
  });

  it("has no place without a finished playoff run", () => {
    expect(bestFinish([team(2011)]).detail).toBe("Never made the playoffs");
    expect(bestFinish([team(2026, { playoff_result: "still_playing" })]).detail).toBe("First playoffs still going");
  });
});

describe("managerEyebrow", () => {
  it("tells current and former managers apart", () => {
    const seasons = [{ year: 2014 }, { year: 2011 }];
    expect(managerEyebrow(true, seasons)).toBe("Manager since 2011");
    expect(managerEyebrow(false, seasons)).toBe("Former manager, 2011 to 2014");
    expect(managerEyebrow(false, [{ year: 2011 }])).toBe("Former manager, 2011");
  });
});

describe("opponents", () => {
  it("counts every scored game with an opponent, Toilet Bowl included", () => {
    const games = [
      game(2, "W"),
      game(2, "T"),
      game(2, "L", { is_regular_season: false, is_toilet_bowl: true }),
      game(2, "L", { points_for: null }),
      bye,
      game(3, "L"),
    ];
    const records = opponentRecords(games, new Set([2]));
    expect(records).toEqual([
      { id: 2, isActive: true, games: 3, wins: 1, ties: 1 },
      { id: 3, isActive: false, games: 1, wins: 0, ties: 0 },
    ]);
    expect(winPercent(records[0])).toBe("50%");
  });

  it("sorts by games or by share of wins, then by games", () => {
    const opponent = (id: number, games: number, wins: number) => ({ id, isActive: true, games, wins, ties: 0 });
    const list = [opponent(1, 10, 5), opponent(2, 20, 10), opponent(3, 15, 3), opponent(4, 4, 4)];
    const ids = (sort: Parameters<typeof sortOpponents>[1]) => sortOpponents(list, sort).map(({ id }) => id);
    expect(ids("most-played")).toEqual([2, 3, 1, 4]);
    expect(ids("best-record")).toEqual([4, 2, 1, 3]);
    expect(ids("worst-record")).toEqual([3, 2, 1, 4]);
  });
});
