import type { Database } from "../../../db_types";
import { formatPoints, formatTeamPoints } from "./labels";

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

/** "scored" is what happened. "adjusted" is totals per season, with points in the latest scoring. */
export type StatsMode = "scored" | "adjusted";
/** For useUrlChoice. The first is the default. */
export const statsModes: [StatsMode, ...StatsMode[]] = ["scored", "adjusted"];
export const statsModeOptions = [
  { value: "scored", label: "As scored" },
  { value: "adjusted", label: "Adjusted" },
] as const satisfies readonly { value: StatsMode; label: string }[];

const share = (total: number, seasons: number) => (seasons ? total / seasons : 0);

/** The numbers that differ between the two modes. Win % and pickups a season are fair already. */
export function standingNumbers(row: LeagueStanding, mode: StatsMode) {
  if (mode === "scored") {
    return {
      titles: row.title_years.length,
      playoffs: row.playoff_trips,
      points: row.points_vs_average,
      highWeeks: row.high_point_weeks,
      lowWeeks: row.low_point_weeks,
      trades: row.trades,
    };
  }
  return {
    // A title can't be won until the season is over.
    titles: share(row.title_years.length, row.finished_seasons),
    playoffs: share(row.playoff_trips, row.total_seasons),
    points: row.adjusted_points_vs_average,
    highWeeks: share(row.high_point_weeks, row.total_seasons),
    lowWeeks: share(row.low_point_weeks, row.total_seasons),
    trades: share(row.trades, row.total_seasons),
  };
}

/** "3", or "0.20" a season. */
export const formatCount = (value: number, mode: StatsMode) => (mode === "scored" ? `${value}` : formatPoints(value, 2));

function sortValue(row: LeagueStanding, sort: StandingSort, mode: StatsMode) {
  const numbers = standingNumbers(row, mode);
  switch (sort) {
    case "win-pct":
      return row.win_pct;
    case "pickups":
      return row.pickups_per_season;
    case "high-weeks":
      return numbers.highWeeks;
    case "low-weeks":
      return numbers.lowWeeks;
    default:
      return numbers[sort];
  }
}

export const count = (total: number, word: string) => `${total} ${word}${total === 1 ? "" : "s"}`;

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

export function sortStandings(rows: readonly LeagueStanding[], sort: StandingSort, mode: StatsMode = "scored") {
  return [...rows].sort((a, b) => sortValue(b, sort, mode) - sortValue(a, sort, mode) || b.win_pct - a.win_pct);
}

const inSeasons = (total: number, seasons: number) => `A season. ${total} in ${seasons}`;

/** The number on a manager's card, and the line that says what it is. */
export function standingSummary(
  row: LeagueStanding,
  sort: StandingSort,
  mode: StatsMode = "scored",
  scoringYear?: number | null
): { value: string; detail: string } {
  const numbers = standingNumbers(row, mode);
  const isAdjusted = mode === "adjusted";
  switch (sort) {
    case "win-pct":
      return {
        value: winPercentage(row.total_games, row.total_wins, row.total_ties),
        detail: `${winLossRecord(row.total_games, row.total_wins, row.total_ties)}, ${count(row.title_years.length, "title")}`,
      };
    case "titles":
      return {
        value: formatCount(numbers.titles, mode),
        detail: isAdjusted ? `${inSeasons(row.title_years.length, row.finished_seasons)} finished` : titleYears(row),
      };
    case "playoffs":
      return {
        value: formatCount(numbers.playoffs, mode),
        detail: isAdjusted
          ? inSeasons(row.playoff_trips, row.total_seasons)
          : `${winLossRecord(row.playoff_games, row.playoff_wins)} in the playoffs`,
      };
    case "points":
      return {
        value: pointsVsAverage(numbers.points),
        detail: isAdjusted
          ? `Points a game vs average${scoringYear ? `, in ${scoringYear} points` : ""}`
          : "Points a game vs league average",
      };
    case "high-weeks":
      return {
        value: formatCount(numbers.highWeeks, mode),
        detail: isAdjusted ? inSeasons(row.high_point_weeks, row.total_seasons) : "Top score of the week",
      };
    case "low-weeks":
      return {
        value: formatCount(numbers.lowWeeks, mode),
        detail: isAdjusted ? inSeasons(row.low_point_weeks, row.total_seasons) : "Bottom score of the week",
      };
    case "pickups":
      return { value: formatPoints(row.pickups_per_season), detail: "Pickups a season" };
    case "trades":
      return {
        value: formatCount(numbers.trades, mode),
        detail: isAdjusted ? inSeasons(row.trades, row.total_seasons) : row.trades === 1 ? "Trade" : "Trades",
      };
  }
}

type RecordKind = "game" | "margin" | "manager";
type RecordText = {
  key: string;
  title: string;
  detail: (row: LeagueRecord, opponent: string) => string;
  /** Replaces `detail` in the adjusted list. */
  adjustedDetail?: (row: LeagueRecord) => string;
};

const gameWeek = (row: LeagueRecord) => `${row.year} Week ${row.week}`;
const against = (row: LeagueRecord, opponent: string) => `${gameWeek(row)}, against ${opponent}`;
const pickupDetail = (row: LeagueRecord) => `${count(row.trades, "trade")} in ${count(row.total_seasons, "season")}`;
const sameInBoth = () => "Same in both views";
const outOf = (row: LeagueRecord) => `${row.scored_value} in ${count(row.total_seasons, "season")}`;
/** "2017, 9-4", or just the record for a career. */
const marginRecord = (row: LeagueRecord) =>
  `${row.year ? `${row.year}, ` : ""}${winLossRecord(row.games, row.wins, row.ties)}`;
const marginDetail = (row: LeagueRecord) =>
  `${marginRecord(row)}, ${row.total_margin > 0 ? "+" : ""}${formatPoints(row.total_margin, 0)} total`;

const recordText: Record<RecordKind, RecordText[]> = {
  game: [
    { key: "highest_score", title: "Highest scores", detail: against },
    { key: "lowest_score", title: "Lowest scores", detail: against },
    {
      key: "biggest_win",
      title: "Biggest wins",
      detail: (row, opponent) => `Over ${opponent}, ${gameWeek(row)}`,
    },
    {
      key: "best_score_in_loss",
      title: "Best scores in a loss",
      detail: (row, opponent) =>
        `${gameWeek(row)}, ${opponent} scored ${formatTeamPoints(row.opponent_points, row.year)}`,
    },
  ],
  margin: [
    { key: "best_season_margin", title: "Best season +/-" },
    { key: "worst_season_margin", title: "Worst season +/-" },
    { key: "best_career_margin", title: "Best career +/-" },
    { key: "worst_career_margin", title: "Worst career +/-" },
  ].map((text) => ({ ...text, detail: marginDetail, adjustedDetail: marginRecord })),
  manager: [
    {
      key: "most_titles",
      title: "Most titles",
      detail: (row) => row.title_years.join(", ") || "None yet",
      adjustedDetail: (row) => `${row.scored_value} in ${row.total_seasons} finished seasons`,
    },
    {
      key: "most_playoff_trips",
      title: "Most playoff trips",
      detail: (row) => `In ${count(row.total_seasons, "season")}`,
      adjustedDetail: outOf,
    },
    {
      key: "most_high_weeks",
      title: "Most high weeks",
      detail: () => "Top score of the week",
      adjustedDetail: outOf,
    },
    {
      key: "most_low_weeks",
      title: "Most low weeks",
      detail: () => "Bottom score of the week",
      adjustedDetail: outOf,
    },
    { key: "most_pickups", title: "Most pickups", detail: pickupDetail, adjustedDetail: sameInBoth },
    { key: "fewest_pickups", title: "Fewest pickups", detail: pickupDetail, adjustedDetail: sameInBoth },
  ],
};

/** The record's number, and one to compare it with: the league average, or the real number. */
function recordValue(row: LeagueRecord, kind: RecordKind, mode: StatsMode) {
  if (row.record.endsWith("_pickups")) return { value: formatPoints(row.scored_value), valueNote: "a season" };
  if (kind === "manager") {
    return mode === "adjusted"
      ? { value: formatCount(row.value, mode), valueNote: `${row.scored_value} total` }
      : { value: `${row.scored_value}`, valueNote: undefined };
  }
  const short = kind === "margin" ? pointsVsAverage : (points: number) => formatPoints(points);
  if (mode === "adjusted") return { value: short(row.value), valueNote: `${short(row.scored_value)} scored` };
  return {
    value: kind === "margin" ? short(row.scored_value) : formatTeamPoints(row.scored_value, row.year),
    valueNote: `lg avg ${formatPoints(row.league_average)}`,
  };
}

/** One card per record, in page order, each with its top five. `rows` come from league_records in the same mode. */
export function recordCards(
  rows: readonly LeagueRecord[],
  kind: RecordKind,
  shortName: (managerId: number) => string,
  mode: StatsMode = "scored"
) {
  return recordText[kind].flatMap(({ key, title, detail, adjustedDetail }) => {
    const entries = rows
      .filter((row) => row.record === key)
      .sort((a, b) => a.place - b.place)
      .map((row) => {
        const text = mode === "adjusted" && adjustedDetail ? adjustedDetail(row) : detail(row, shortName(row.opponent_id));
        const showsAverage = mode === "adjusted" && kind !== "manager";
        return {
          place: row.place,
          managerId: row.manager_id,
          managerName: row.manager_name,
          ...recordValue(row, kind, mode),
          detail: showsAverage ? `${text}, lg avg ${formatPoints(row.league_average)}` : text,
        };
      });
    return entries.length ? [{ key, title, entries }] : [];
  });
}
