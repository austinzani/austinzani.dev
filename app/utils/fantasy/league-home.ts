import type { Database } from "../../../db_types";
import { formatPoints } from "./labels";

type Functions = Database["public"]["Functions"];
export type LeagueStanding = Functions["league_standings"]["Returns"][number];
export type LeagueRecord = Functions["league_records"]["Returns"][number];

export const standingSorts = [
  { value: "win-pct", label: "Win %" },
  { value: "titles", label: "Titles" },
  { value: "playoffs", label: "Playoffs" },
  { value: "points", label: "Points" },
  { value: "high-weeks", label: "High weeks" },
  { value: "low-weeks", label: "Low weeks" },
  { value: "pickups", label: "Pickups" },
  { value: "trades", label: "Trades" },
] as const;
export type StandingSort = (typeof standingSorts)[number]["value"];
/** For useUrlChoice. The first is the default. */
export const standingSortValues = standingSorts.map(({ value }) => value) as [StandingSort, ...StandingSort[]];

const sortValue: Record<StandingSort, (row: LeagueStanding) => number> = {
  "win-pct": (row) => row.win_pct,
  titles: (row) => row.title_years.length,
  playoffs: (row) => row.playoff_trips,
  points: (row) => row.points_vs_average,
  "high-weeks": (row) => row.high_point_weeks,
  "low-weeks": (row) => row.low_point_weeks,
  pickups: (row) => row.pickups_per_season,
  trades: (row) => row.trades,
};

const count = (total: number, word: string) => `${total} ${word}${total === 1 ? "" : "s"}`;

/** ".561", with a tie as half a win, or "-" for a manager who hasn't played yet. */
export const winPercentage = (games: number, wins: number, ties = 0) =>
  games ? ((wins + ties / 2) / games).toFixed(3).replace(/^0/, "") : "-";

/** "14-12", or "14-10-2" with ties. */
export const winLossRecord = (games: number, wins: number, ties = 0) =>
  `${wins}-${games - wins - ties}${ties ? `-${ties}` : ""}`;

/** "+3.1" */
export const pointsVsAverage = (points: number | null) =>
  points === null ? "-" : `${points > 0 ? "+" : ""}${formatPoints(points)}`;

export const titleYears = (row: LeagueStanding) => row.title_years.join(", ") || "None yet";

export function sortStandings(rows: readonly LeagueStanding[], sort: StandingSort) {
  const value = sortValue[sort];
  return [...rows].sort((a, b) => value(b) - value(a) || b.win_pct - a.win_pct);
}

/** The number on a manager's card, and the line that says what it is. */
export function standingSummary(row: LeagueStanding, sort: StandingSort): { value: string; detail: string } {
  switch (sort) {
    case "win-pct":
      return {
        value: winPercentage(row.total_games, row.total_wins, row.total_ties),
        detail: `${winLossRecord(row.total_games, row.total_wins, row.total_ties)}, ${count(row.title_years.length, "title")}`,
      };
    case "titles":
      return { value: `${row.title_years.length}`, detail: titleYears(row) };
    case "playoffs":
      return {
        value: `${row.playoff_trips}`,
        detail: `${winLossRecord(row.playoff_games, row.playoff_wins)} in the playoffs`,
      };
    case "points":
      return { value: pointsVsAverage(row.points_vs_average), detail: "Points a game vs league average" };
    case "high-weeks":
      return { value: `${row.high_point_weeks}`, detail: "Top score of the week" };
    case "low-weeks":
      return { value: `${row.low_point_weeks}`, detail: "Bottom score of the week" };
    case "pickups":
      return { value: formatPoints(row.pickups_per_season), detail: "Pickups a season" };
    case "trades":
      return { value: `${row.trades}`, detail: row.trades === 1 ? "Trade" : "Trades" };
  }
}

type RecordText = {
  key: string;
  title: string;
  value: (row: LeagueRecord) => string;
  detail: (row: LeagueRecord, opponent: string) => string;
};

// The league scored in whole points until 2015.
const gamePoints = (points: number, year: number) => formatPoints(points, year < 2015 ? 0 : 2);
const gameValue = (row: LeagueRecord) => gamePoints(row.value, row.year);
const gameWeek = (row: LeagueRecord) => `${row.year} Week ${row.week}`;
const wholeValue = (row: LeagueRecord) => `${row.value}`;
const pickupValue = (row: LeagueRecord) => formatPoints(row.value);
const pickupDetail = (row: LeagueRecord) =>
  `${count(row.trades, "trade")} in ${count(row.total_seasons, "season")}`;

const recordText: Record<"game" | "manager", RecordText[]> = {
  game: [
    {
      key: "highest_score",
      title: "Highest scores",
      value: gameValue,
      detail: (row, opponent) => `${gameWeek(row)}, against ${opponent}`,
    },
    {
      key: "lowest_score",
      title: "Lowest scores",
      value: gameValue,
      detail: (row, opponent) => `${gameWeek(row)}, against ${opponent}`,
    },
    {
      key: "biggest_win",
      title: "Biggest wins",
      value: gameValue,
      detail: (row, opponent) => `Over ${opponent}, ${gameWeek(row)}`,
    },
    {
      key: "best_score_in_loss",
      title: "Best scores in a loss",
      value: gameValue,
      detail: (row, opponent) =>
        `${gameWeek(row)}, ${opponent} scored ${gamePoints(row.opponent_points, row.year)}`,
    },
  ],
  manager: [
    {
      key: "most_titles",
      title: "Most titles",
      value: wholeValue,
      detail: (row) => row.title_years.join(", ") || "None yet",
    },
    {
      key: "most_playoff_trips",
      title: "Most playoff trips",
      value: wholeValue,
      detail: (row) => `In ${count(row.total_seasons, "season")}`,
    },
    {
      key: "most_high_weeks",
      title: "Most high weeks",
      value: wholeValue,
      detail: () => "Top score of the week",
    },
    {
      key: "most_low_weeks",
      title: "Most low weeks",
      value: wholeValue,
      detail: () => "Bottom score of the week",
    },
    { key: "most_pickups", title: "Most pickups a season", value: pickupValue, detail: pickupDetail },
    { key: "fewest_pickups", title: "Fewest pickups a season", value: pickupValue, detail: pickupDetail },
  ],
};

/** One card per record, in page order, each with its top five. */
export function recordCards(
  rows: readonly LeagueRecord[],
  kind: "game" | "manager",
  shortName: (managerId: number) => string
) {
  return recordText[kind].flatMap(({ key, title, value, detail }) => {
    const entries = rows
      .filter((row) => row.record === key)
      .sort((a, b) => a.place - b.place)
      .map((row) => ({
        place: row.place,
        managerId: row.manager_id,
        managerName: row.manager_name,
        value: value(row),
        detail: detail(row, shortName(row.opponent_id)),
      }));
    return entries.length ? [{ key, title, entries }] : [];
  });
}
