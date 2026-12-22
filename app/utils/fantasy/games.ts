import type { Database } from "../../../db_types";
import { managerName } from "./labels";

export type GameRow = Pick<
  Database["public"]["Views"]["game_detail"]["Row"],
  | "year" | "week" | "is_playoffs" | "is_winners_bracket" | "is_toilet_bowl" | "is_bye_week" | "winning_manager_id"
  | "home_manager_id" | "home_manager_name" | "home_team" | "home_logo_path" | "home_score"
  | "away_manager_id" | "away_manager_name" | "away_team" | "away_logo_path" | "away_score"
>;
/** The columns of game_detail that readGames needs. */
export const gameColumns =
  "year, week, is_playoffs, is_winners_bracket, is_toilet_bowl, is_bye_week, winning_manager_id, home_manager_id, home_manager_name, home_team, home_logo_path, home_score, away_manager_id, away_manager_name, away_team, away_logo_path, away_score";

export type GameWeeks = { year: number; regular_season_weeks: number; total_weeks: number };

/**
 * What a game was for. "consolation" is everything after the regular season
 * that couldn't lead to the title or the Toilet Bowl.
 */
export type GameStage = "regular" | "playoffs" | "toilet-bowl" | "third-place" | "consolation";

export type GameSide = {
  managerId: number;
  managerName: string;
  teamName: string;
  logoPath: string | null;
  /** Null before the game, and for a bye week with no lineup. */
  score: number | null;
  isWinner: boolean;
};

export type Game = {
  year: number;
  week: number;
  stage: GameStage;
  /** 0 for the last week of the season, 1 for the week before it. */
  weeksLeft: number;
  home: GameSide;
  /** Null for a bye. */
  away: GameSide | null;
  /** ESPN settled a level game on bench points. */
  wonOnBench: boolean;
};

const inBracket = (row: GameRow) => Boolean(row.is_winners_bracket) && !row.is_bye_week;

function stageOf(row: GameRow, weeks: GameWeeks, semifinalLosers: Set<number>): GameStage {
  const week = row.week ?? 0;
  if (week <= weeks.regular_season_weeks) return "regular";
  const bracket = row.is_toilet_bowl ? "toilet-bowl" : "playoffs";
  // Only a bye in the first week leads somewhere. Later ones mean a team was out.
  if (row.is_bye_week) return week === weeks.regular_season_weeks + 1 ? bracket : "consolation";
  if (row.is_winners_bracket) return bracket;
  const isThirdPlace =
    week === weeks.total_weeks &&
    [row.home_manager_id, row.away_manager_id].every((id) => id !== null && semifinalLosers.has(id));
  return isThirdPlace ? "third-place" : "consolation";
}

/** A season's game_detail rows as games, in week order. */
export function readGames(rows: readonly GameRow[], weeks: GameWeeks): Game[] {
  const semifinalLosers = new Set(
    rows.flatMap((row) =>
      row.week === weeks.total_weeks - 1 && row.is_playoffs && inBracket(row) && row.winning_manager_id !== null
        ? [row.home_manager_id, row.away_manager_id].filter(
            (id): id is number => id !== null && id !== row.winning_manager_id
          )
        : []
    )
  );
  return rows
    .flatMap((row): Game[] => {
      if (row.week === null || row.home_manager_id === null) return [];
      const isBye = Boolean(row.is_bye_week) || row.away_manager_id === null;
      return [
        {
          year: weeks.year,
          week: row.week,
          stage: stageOf(row, weeks, semifinalLosers),
          weeksLeft: weeks.total_weeks - row.week,
          home: {
            managerId: row.home_manager_id,
            managerName: managerName(row.home_manager_name ?? ""),
            teamName: (row.home_team ?? "").trim(),
            logoPath: row.home_logo_path,
            score: isBye ? row.home_score || null : row.home_score,
            isWinner: !isBye && row.winning_manager_id === row.home_manager_id,
          },
          away:
            isBye || row.away_manager_id === null
              ? null
              : {
                  managerId: row.away_manager_id,
                  managerName: managerName(row.away_manager_name ?? ""),
                  teamName: (row.away_team ?? "").trim(),
                  logoPath: row.away_logo_path,
                  score: row.away_score,
                  isWinner: row.winning_manager_id === row.away_manager_id,
                },
          wonOnBench: !isBye && row.winning_manager_id !== null && row.home_score === row.away_score,
        },
      ];
    })
    .sort((a, b) => a.week - b.week || Number(!a.away) - Number(!b.away) || a.home.managerId - b.home.managerId);
}

/** Winner first. The home side comes first before there's a winner. */
export const sidesByResult = ({ home, away }: Game): GameSide[] =>
  away ? (away.isWinner ? [away, home] : [home, away]) : [home];

export const findGame = (games: readonly Game[], week: number, managerId: number) =>
  games.find((game) => game.week === week && (game.home.managerId === managerId || game.away?.managerId === managerId));

export type GameSection = { title: string; week: number; games: Game[] };

const sectionTitles: Record<"playoffs" | "toilet-bowl" | "consolation", (weeksLeft: number) => string> = {
  playoffs: (weeksLeft) => ["Final", "Semifinals"][weeksLeft] ?? "First round",
  "toilet-bowl": (weeksLeft) => ["Toilet Bowl", "Toilet Bowl, second round"][weeksLeft] ?? "Toilet Bowl, first round",
  consolation: () => "Consolation games",
};

/** One part of the weeks after the regular season, last week first. */
export function roundSections(games: readonly Game[], part: keyof typeof sectionTitles): GameSection[] {
  const inPart = games.filter((game) => game.stage === part || (part === "consolation" && game.stage === "third-place"));
  const weeks = [...new Set(inPart.map((game) => game.week))].sort((a, b) => b - a);
  return weeks.map((week) => {
    const weekGames = inPart.filter((game) => game.week === week);
    return {
      week,
      title: sectionTitles[part](weekGames[0].weeksLeft),
      games: [...weekGames].sort((a, b) => Number(b.stage === "third-place") - Number(a.stage === "third-place")),
    };
  });
}

/** The heading of a game's own page. */
export function gameTitle({ stage, week, weeksLeft, away }: Game) {
  switch (stage) {
    case "regular":
      return away ? `Week ${week}` : `Week ${week} bye`;
    case "playoffs":
      if (!away) return "First-round bye";
      return ["The final", "Semifinal"][weeksLeft] ?? "First round";
    case "toilet-bowl":
      return away ? sectionTitles["toilet-bowl"](weeksLeft) : "Toilet Bowl bye";
    case "third-place":
      return "Third-place game";
    case "consolation":
      return away ? "Consolation game" : "No opponent";
  }
}
