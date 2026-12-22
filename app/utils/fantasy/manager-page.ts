import type { Database } from "../../../db_types";
import { formatPoints, listText, ordinal } from "./labels";
import { count, winLossRecord, winPercentage, type LeagueStanding } from "./league-home";

type ManagerSeasonRow = Pick<
  Database["public"]["Functions"]["manager_seasons"]["Returns"][number],
  | "year"
  | "team_name"
  | "logo_path"
  | "status"
  | "total_games"
  | "total_wins"
  | "total_ties"
  | "playoff_games"
  | "playoff_wins"
  | "total_points_for"
  | "total_points_against"
  | "high_point_weeks"
  | "low_point_weeks"
>;
type TeamSeasonRow = Pick<
  Database["public"]["Views"]["team_season"]["Row"],
  "year" | "points_per_game" | "league_points_per_game" | "playoff_result" | "place" | "is_toilet_bowl_loser"
>;
export type ManagerGame = Pick<
  Database["public"]["Views"]["manager_game"]["Row"],
  "year" | "opponent_id" | "points_for" | "won" | "tied" | "is_regular_season" | "is_playoff_game" | "is_bye_week" | "is_toilet_bowl"
>;

export type ManagerSeason = {
  year: number;
  teamName: string;
  logoPath: string | null;
  isComplete: boolean;
  games: number;
  wins: number;
  ties: number;
  pointsFor: number;
  pointsAgainst: number;
  pointsPerGame: number | null;
  vsAverage: number | null;
  highWeeks: number;
  lowWeeks: number;
  result: string;
  isChampion: boolean;
};

/** Playoff rounds a team is through, by winning or by a bye. */
const roundsPassed = (games: readonly ManagerGame[], year: number) =>
  games.filter(
    (game) =>
      game.year === year &&
      ((game.is_playoff_game && game.won) ||
        (game.is_bye_week && !game.is_regular_season && !game.is_toilet_bowl && game.points_for !== null))
  ).length;

function seasonResult(row: ManagerSeasonRow, team: TeamSeasonRow | undefined, games: readonly ManagerGame[]) {
  if (row.status === "upcoming") return "Not started yet";
  if (team?.is_toilet_bowl_loser) return "Toilet Bowl loser";
  switch (team?.playoff_result) {
    case "champion":
      return "Champion";
    case "missed_playoffs":
      return "Missed the playoffs";
    case "lost_final":
      return "Lost the final";
    case "lost_first_round":
    case "lost_semifinal":
      return `Playoffs, ${winLossRecord(row.playoff_games, row.playoff_wins)}`;
    case "still_playing":
      return ["Still in the playoffs", "In the semifinals", "In the final"][roundsPassed(games, row.year)] ?? "Still in the playoffs";
    default:
      return "Season in progress";
  }
}

/** The manager's seasons, newest first. */
export function managerSeasons(
  rows: readonly ManagerSeasonRow[],
  teams: readonly TeamSeasonRow[],
  games: readonly ManagerGame[]
): ManagerSeason[] {
  return rows
    .map((row) => {
      const team = teams.find(({ year }) => year === row.year);
      const perGame = team?.points_per_game ?? null;
      const average = team?.league_points_per_game ?? null;
      return {
        year: row.year,
        teamName: row.team_name.trim(),
        logoPath: row.logo_path,
        isComplete: row.status === "complete",
        games: row.total_games,
        wins: row.total_wins,
        ties: row.total_ties,
        pointsFor: row.total_points_for,
        pointsAgainst: row.total_points_against,
        pointsPerGame: perGame,
        vsAverage: perGame === null || average === null ? null : perGame - average,
        highWeeks: row.high_point_weeks,
        lowWeeks: row.low_point_weeks,
        result: seasonResult(row, team, games),
        isChampion: team?.playoff_result === "champion",
      };
    })
    .sort((a, b) => b.year - a.year);
}

/** "Manager since 2011", or the years a former manager played. */
export function managerEyebrow(isActive: boolean, seasons: readonly { year: number }[]) {
  if (!seasons.length) return isActive ? "Manager" : "Former manager";
  const years = seasons.map(({ year }) => year);
  const first = Math.min(...years);
  const last = Math.max(...years);
  if (isActive) return `Manager since ${first}`;
  return `Former manager, ${first === last ? first : `${first} to ${last}`}`;
}

export const managerSubtitle = (row: LeagueStanding) =>
  [
    winLossRecord(row.total_games, row.total_wins, row.total_ties),
    count(row.playoff_trips, "playoff trip"),
    count(row.title_years.length, "title"),
  ].join(", ");

/** The best place a manager has finished in a completed season, and when. */
export function bestFinish(teams: readonly TeamSeasonRow[]): { value: string; detail: string } {
  const places = teams.flatMap(({ year, place }) => (year === null || place === null ? [] : [{ year, place }]));
  if (!places.length) {
    const madeIt = teams.some(({ playoff_result }) => playoff_result && playoff_result !== "missed_playoffs");
    return madeIt
      ? { value: "None yet", detail: "First playoffs still going" }
      : { value: "None", detail: "Never made the playoffs" };
  }
  const best = Math.min(...places.map(({ place }) => place));
  const years = places
    .filter(({ place }) => place === best)
    .map(({ year }) => `${year}`)
    .sort();
  const plural = years.length === 1 ? "" : "s";
  const detail =
    best === 1
      ? `Won the ${listText(years)} title${plural}`
      : best === 2
        ? `Lost the ${listText(years)} final${plural}`
        : `In ${listText(years)}`;
  return { value: ordinal(best), detail };
}

export function managerFacts(row: LeagueStanding, teams: readonly TeamSeasonRow[]) {
  const best = bestFinish(teams);
  return [
    {
      label: "Record",
      value: winLossRecord(row.total_games, row.total_wins, row.total_ties),
      detail: `${winPercentage(row.total_games, row.total_wins, row.total_ties)}, regular season`,
    },
    {
      label: "Playoffs",
      value: `${row.playoff_trips} of ${row.total_seasons}`,
      detail: row.playoff_games
        ? `${winLossRecord(row.playoff_games, row.playoff_wins)} in playoff games`
        : "No playoff games",
    },
    { label: "Best finish", ...best, highlight: true },
    {
      label: "High / low weeks",
      value: `${row.high_point_weeks} / ${row.low_point_weeks}`,
      detail: "Top or bottom score of the week",
    },
  ] as const;
}

export type Opponent = { id: number; isActive: boolean; games: number; wins: number; ties: number };

/** Every game against each opponent, playoffs, consolation and Toilet Bowl included. */
export function opponentRecords(games: readonly ManagerGame[], activeIds: ReadonlySet<number>): Opponent[] {
  const byId = new Map<number, Opponent>();
  for (const { opponent_id: id, points_for, won, tied } of games) {
    if (id === null || points_for === null) continue;
    const opponent = byId.get(id) ?? { id, isActive: activeIds.has(id), games: 0, wins: 0, ties: 0 };
    byId.set(id, {
      ...opponent,
      games: opponent.games + 1,
      wins: opponent.wins + (won ? 1 : 0),
      ties: opponent.ties + (tied ? 1 : 0),
    });
  }
  return [...byId.values()];
}

export const opponentSorts = [
  { value: "most-played", label: "Most played" },
  { value: "best-record", label: "Best record" },
  { value: "worst-record", label: "Worst record" },
] as const;
export type OpponentSort = (typeof opponentSorts)[number]["value"];
/** For useUrlChoice. The first is the default. */
export const opponentSortValues = opponentSorts.map(({ value }) => value) as [OpponentSort, ...OpponentSort[]];

const winShare = ({ games, wins, ties }: Opponent) => (wins + ties / 2) / games;

export const winPercent = (opponent: Opponent) => `${formatPoints(winShare(opponent) * 100, 0)}%`;

export function sortOpponents(opponents: readonly Opponent[], sort: OpponentSort) {
  const byGames = (a: Opponent, b: Opponent) => b.games - a.games;
  const byShare = (a: Opponent, b: Opponent) => winShare(b) - winShare(a);
  return [...opponents].sort((a, b) => {
    if (sort === "most-played") return byGames(a, b) || byShare(a, b) || a.id - b.id;
    return (sort === "best-record" ? byShare(a, b) : byShare(b, a)) || byGames(a, b) || a.id - b.id;
  });
}
