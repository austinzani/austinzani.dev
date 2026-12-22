import { describe, expect, it } from "vitest";
import { findGame, gameTitle, readGames, roundSections, sidesByResult, type GameRow } from "./games";

const weeks = { year: 2023, regular_season_weeks: 14, total_weeks: 17 };

const row = (week: number, home: number, away: number | null, winner: number | null, values: Partial<GameRow> = {}): GameRow => ({
  year: 2023,
  week,
  is_playoffs: week > 14,
  is_winners_bracket: week > 14,
  is_toilet_bowl: false,
  is_bye_week: away === null,
  winning_manager_id: winner,
  home_manager_id: home,
  home_manager_name: `manager ${home}`,
  home_team: ` Team ${home} `,
  home_logo_path: null,
  home_score: winner === home ? 100 : 90,
  away_manager_id: away,
  away_manager_name: away === null ? null : `manager ${away}`,
  away_team: away === null ? null : `Team ${away}`,
  away_logo_path: null,
  away_score: away === null ? null : winner === away ? 100 : 90,
  ...values,
});
const consolation = { is_winners_bracket: false };
const toiletBowl = { is_playoffs: false, is_toilet_bowl: true };

const season = [
  row(10, 1, 2, 1),
  row(15, 3, 6, 6),
  row(15, 4, 5, 4),
  row(15, 1, null, null, consolation),
  row(15, 7, 8, 7, toiletBowl),
  row(15, 9, null, null, { ...toiletBowl, ...consolation }),
  row(16, 1, 6, 1),
  row(16, 2, 4, 4),
  row(16, 3, 5, 5, consolation),
  row(17, 1, 4, 1),
  row(17, 3, 5, 3, consolation),
  row(17, 2, 6, 2, consolation),
  row(17, 8, null, null, { ...toiletBowl, ...consolation }),
];
const games = readGames(season, weeks);
const titleOf = (week: number, managerId: number) => gameTitle(findGame(games, week, managerId)!);

describe("readGames", () => {
  it("names each game by what it was for", () => {
    expect(titleOf(10, 2)).toBe("Week 10");
    expect(titleOf(15, 6)).toBe("First round");
    expect(titleOf(15, 1)).toBe("First-round bye");
    expect(titleOf(15, 8)).toBe("Toilet Bowl, first round");
    expect(titleOf(15, 9)).toBe("Toilet Bowl bye");
    expect(titleOf(16, 6)).toBe("Semifinal");
    expect(titleOf(16, 3)).toBe("Consolation game");
    expect(titleOf(17, 4)).toBe("The final");
  });

  it("calls the last-week game between the semifinal losers the third-place game", () => {
    expect(titleOf(17, 6)).toBe("Third-place game");
    expect(titleOf(17, 5)).toBe("Consolation game");
  });

  it("doesn't call a late bye part of the bracket", () => {
    expect(titleOf(17, 8)).toBe("No opponent");
  });

  it("finds a game from either side", () => {
    expect(findGame(games, 16, 1)).toBe(findGame(games, 16, 6));
    expect(findGame(games, 16, 99)).toBeUndefined();
  });

  it("uses the recorded winner of a level game", () => {
    const [game] = readGames([row(6, 1, 2, 2, { home_score: 65, away_score: 65 })], weeks);
    expect(game.wonOnBench).toBe(true);
    expect(sidesByResult(game).map((side) => side.managerId)).toEqual([2, 1]);
  });

  it("has no score for a bye week without a lineup, and no winner before a game", () => {
    const [bye] = readGames([row(15, 1, null, null, { home_score: 0 })], weeks);
    expect(bye.home.score).toBeNull();
    const [next] = readGames([row(16, 1, 2, null, { home_score: null, away_score: null })], weeks);
    expect(sidesByResult(next).map((side) => side.isWinner)).toEqual([false, false]);
    expect(next.wonOnBench).toBe(false);
  });
});

describe("roundSections", () => {
  it("lists rounds from the last one back, with byes after the games", () => {
    const sections = roundSections(games, "playoffs");
    expect(sections.map(({ title, week }) => [title, week])).toEqual([["Final", 17], ["Semifinals", 16], ["First round", 15]]);
    expect(sections[2].games.map((game) => game.home.managerId)).toEqual([3, 4, 1]);
  });

  it("puts the third-place game first among the consolation games", () => {
    expect(roundSections(games, "consolation")[0].games.map((game) => game.home.managerId)).toEqual([2, 3, 8]);
  });
});
