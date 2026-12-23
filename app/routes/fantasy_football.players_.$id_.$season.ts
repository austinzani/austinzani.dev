import { json, type LoaderFunctionArgs } from "@remix-run/node";

import { gameColumns, readGames, sidesByResult } from "~/utils/fantasy/games";
import type { HistoryMove, HistoryWeek, SeasonFinal } from "~/utils/fantasy/player-history";
import { careerSeasons, type CareerRow } from "~/utils/fantasy/player-page";
import { possibleStarts, type PossibleStart } from "~/utils/fantasy/possible-starts.server";
import supabase from "~/utils/supabase";

/** Everything the pop-up shows about one season of a player. */
export type PlayerSeasonData = {
  player: { id: number; name: string; position: string; headshotPath: string | null };
  year: number;
  /** Every season there is something to show for. */
  years: number[];
  nflTeam: string | null;
  /** Null when the player has no stats that season. */
  points: number | null;
  finish: number | null;
  startPoints: number;
  starts: number;
  rostersKnown: boolean;
  lastWeek: number;
  totalWeeks: number;
  weeks: HistoryWeek[];
  moves: HistoryMove[];
  final: SeasonFinal | null;
  possibleStarts: PossibleStart[];
};

export const loader = async ({ params }: LoaderFunctionArgs) => {
  const [id, year] = [params.id, params.season].map((text) => (/^\d{1,9}$/.test(text ?? "") ? Number(text) : 0));
  const missing = () => json({ error: "missing" as const }, { status: 404 });
  if (!id || !year) return missing();

  const [player, season, career, weeks, moves, games, possible] = await Promise.all([
    supabase.from("player").select("id, name, position, headshot_path").eq("id", id).maybeSingle(),
    supabase
      .from("season")
      .select("year, status, regular_season_weeks, total_weeks, current_week")
      .eq("year", year)
      .maybeSingle(),
    supabase.rpc("player_career", { player: id }),
    supabase.rpc("player_season", { player: id, season_year: year }),
    supabase.rpc("player_moves", { player: id, season_year: year }),
    supabase.from("game_detail").select(gameColumns).eq("year", year),
    possibleStarts(id, year),
  ]);
  const error = [player, season, career, weeks, moves, games, possible].find((result) => result.error)?.error;
  if (error) {
    console.error(`Player ${id} in ${year} could not be loaded:`, error.message);
    return json({ error: "failed" as const }, { status: 500 });
  }
  if (!player.data || !season.data) return missing();

  const seasons = careerSeasons((career.data ?? []) as CareerRow[]);
  const shown = seasons.find((row) => row.year === year);
  const totalWeeks = season.data.total_weeks ?? season.data.regular_season_weeks + 3;
  const finalGame = readGames(games.data ?? [], { ...season.data, total_weeks: totalWeeks }).find(
    (game) => game.stage === "playoffs" && !game.weeksLeft && game.away
  );
  const [winner, loser] = finalGame ? sidesByResult(finalGame) : [];

  const data: PlayerSeasonData = {
    player: {
      id,
      name: player.data.name,
      position: player.data.position,
      headshotPath: player.data.headshot_path,
    },
    year,
    years: [...new Set([...seasons.map((row) => row.year), year])].sort((a, b) => a - b),
    nflTeam: shown?.nflTeam ?? null,
    points: shown?.hasPlayed ? shown.points : null,
    finish: shown?.finish ?? null,
    startPoints: shown?.startPoints ?? 0,
    starts: shown?.stints.reduce((sum, stint) => sum + stint.starts, 0) ?? 0,
    rostersKnown: year >= 2018,
    lastWeek: season.data.status === "upcoming" ? 0 : Math.min(season.data.current_week ?? totalWeeks, totalWeeks),
    totalWeeks,
    weeks: (weeks.data ?? []).map((row) => ({
      week: row.week,
      points: row.points,
      managerId: row.manager_id,
      isStarter: Boolean(row.is_starter),
      isInferred: row.certainty === "inferred" || row.certainty === "less_certain",
    })),
    moves: (moves.data ?? []) as HistoryMove[],
    final:
      winner?.isWinner && loser
        ? {
            week: totalWeeks,
            winnerId: winner.managerId,
            loserId: loser.managerId,
            margin: (winner.score ?? 0) - (loser.score ?? 0),
          }
        : null,
    possibleStarts: possible.data ?? [],
  };
  return json({ error: null, ...data });
};
