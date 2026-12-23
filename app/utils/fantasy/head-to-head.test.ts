import { describe, expect, it } from "vitest";
import type { GameRow } from "./games";
import { barShare, comparePair, marginText, pairGames, pairRecord, resultText } from "./head-to-head";

const seasons = [
  { year: 2013, regular_season_weeks: 13, total_weeks: 16 },
  { year: 2023, regular_season_weeks: 14, total_weeks: 17 },
  { year: 2024, regular_season_weeks: 14, total_weeks: null },
];

type Played = { home: number; away: number; homeScore: number | null; awayScore: number | null; winner: number | null };

const row = (year: number, week: number, game: Played, values: Partial<GameRow> = {}): GameRow => ({
  year,
  week,
  is_playoffs: false,
  is_winners_bracket: false,
  is_toilet_bowl: false,
  is_bye_week: false,
  winning_manager_id: game.winner,
  home_manager_id: game.home,
  home_manager_name: "home",
  home_team: "Home",
  home_logo_path: null,
  home_score: game.homeScore as number,
  away_manager_id: game.away,
  away_manager_name: "away",
  away_team: "Away",
  away_logo_path: null,
  away_score: game.awayScore,
  ...values,
});

const rows = [
  row(2013, 6, { home: 1, away: 2, homeScore: 65, awayScore: 65, winner: 2 }),
  row(2013, 14, { home: 2, away: 1, homeScore: 92, awayScore: 97, winner: 1 }, { is_playoffs: true, is_winners_bracket: true }),
  row(2023, 15, { home: 1, away: 2, homeScore: 80.5, awayScore: 100, winner: 2 }, { is_playoffs: true }),
  row(2023, 16, { home: 1, away: 2, homeScore: 120, awayScore: 99.75, winner: 1 }, { is_toilet_bowl: true, is_winners_bracket: true }),
  row(2023, 3, { home: 2, away: 1, homeScore: 110, awayScore: 90, winner: 2 }),
];
const games = pairGames(rows, seasons, 1);
const valueOf = (label: string, from = games) => {
  const stat = comparePair(from, [0, 0]).find((entry) => entry.label === label);
  return stat && [stat.left, stat.right, stat.better];
};

describe("pairGames", () => {
  it("puts the newest game first, with the first manager always on the left", () => {
    expect(games.map(({ year, week, left, right }) => [year, week, left, right])).toEqual([
      [2023, 16, 120, 99.75],
      [2023, 15, 80.5, 100],
      [2023, 3, 90, 110],
      [2013, 14, 97, 92],
      [2013, 6, 65, 65],
    ]);
  });

  it("tells playoff, consolation and Toilet Bowl games apart", () => {
    expect(games.map(({ kind }) => kind)).toEqual(["Toilet Bowl", "Consolation", null, "Playoffs", null]);
  });

  it("leaves out games that haven't been played", () => {
    const unplayed = [
      row(2024, 5, { home: 1, away: 2, homeScore: 0, awayScore: 0, winner: null }),
      row(2024, 9, { home: 1, away: 2, homeScore: null, awayScore: null, winner: null }),
    ];
    expect(pairGames(unplayed, seasons, 1)).toEqual([]);
  });
});

describe("pairRecord", () => {
  it("gives a level game to whoever won on bench points", () => {
    expect(pairRecord(games)).toEqual({ left: 2, right: 3, ties: 0 });
  });

  it("counts a level game with no winner as a tie", () => {
    const tie = pairGames([row(2024, 2, { home: 1, away: 2, homeScore: 90, awayScore: 90, winner: null })], seasons, 1);
    expect(pairRecord(tie)).toEqual({ left: 0, right: 0, ties: 1 });
    expect(resultText(tie[0], "Ann", "Bo")).toBe("Tie");
  });
});

describe("resultText", () => {
  it("says who won and by how much, in whole points before 2015", () => {
    expect(games.map((game) => resultText(game, "Ann", "Bo"))).toEqual([
      "Ann by 20.25",
      "Bo by 19.50",
      "Bo by 20.00",
      "Ann by 5",
      "Bo on bench points",
    ]);
  });
});

describe("comparePair", () => {
  it("splits wins by the kind of game", () => {
    expect(valueOf("Regular season")).toEqual(["0", "2", "right"]);
    expect(valueOf("Playoff games")).toEqual(["1", "0", "left"]);
    expect(valueOf("Consolation games")).toEqual(["0", "1", "right"]);
    expect(valueOf("Toilet Bowl games")).toEqual(["1", "0", "left"]);
  });

  it("only mentions the Toilet Bowl when they met there", () => {
    expect(valueOf("Toilet Bowl games", games.filter(({ kind }) => kind !== "Toilet Bowl"))).toBeUndefined();
  });

  it("compares points and winning margins", () => {
    expect(valueOf("Points")).toEqual(["452.50", "466.75", "right"]);
    expect(valueOf("Points a game")).toEqual(["90.5", "93.3", "right"]);
    expect(valueOf("Biggest win by")).toEqual(["20.25", "20.00", "left"]);
    expect(valueOf("Average win by")).toEqual(["12.6", "19.8", "right"]);
  });

  it("shows no margin for a manager who never won", () => {
    expect(valueOf("Biggest win by", [games[0]])).toEqual(["20.25", "-", "left"]);
    expect(valueOf("Average win by", [games[0]])).toEqual(["20.3", "-", "left"]);
  });

  it("shows no margin for a manager whose only win was on bench points", () => {
    const onBench = [games[0], games[4]];
    expect(valueOf("Regular season", onBench)).toEqual(["0", "1", "right"]);
    expect(valueOf("Biggest win by", onBench)).toEqual(["20.25", "-", "left"]);
    expect(valueOf("Average win by", onBench)).toEqual(["20.3", "-", "left"]);
  });

  it("marks neither side when the shown numbers match", () => {
    expect(valueOf("League titles")).toEqual(["0", "0", null]);
  });
});

describe("marginText", () => {
  it("gives the winning margin, in whole points before 2015", () => {
    expect(games.map(marginText)).toEqual(["+20.25", "+19.50", "+20.00", "+5", "+0"]);
  });
});

describe("barShare", () => {
  it("is 1 for the biggest margin and nothing for a tie", () => {
    expect(games.map((game) => Math.round(barShare(game, games) * 100))).toEqual([100, 96, 99, 25, 0]);
  });

  it("copes when every game was level", () => {
    expect(barShare(games[4], [games[4]])).toBe(0);
  });
});
