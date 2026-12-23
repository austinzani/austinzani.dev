import supabase from "~/utils/supabase";
import type { Database } from "../../db_types";

export type Game = Database["public"]["Views"]["game_detail"]["Row"];

/** One week's games plus the round name used in kickers ("Playoffs", "Championship"). */
export async function getWeek(year: number, week: number) {
  const [{ data: games }, { data: season }] = await Promise.all([
    supabase.rpc("week_matchups", { season_year: year, selected_week: week }),
    supabase.from("season").select("*").eq("year", year).maybeSingle(),
  ]);
  if (!games?.length || !season) return null;
  const isPlayoffs = week > season.regular_season_weeks;
  const isFinalWeek = week === season.total_weeks;
  return { games, season, isPlayoffs, isFinalWeek };
}

export const isPlayed = (game: Game) =>
  !game.is_bye_week && game.home_score !== null && game.away_score !== null && (game.home_score > 0 || game.away_score > 0);

/** Level games were settled on bench points, so the scores can't say who won. */
export const isHomeWin = (game: Game) =>
  game.winning_manager_id
    ? game.winning_manager_id === game.home_manager_id
    : (game.home_score ?? 0) >= (game.away_score ?? 0);
