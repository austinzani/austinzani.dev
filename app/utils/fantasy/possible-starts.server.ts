import supabase from "~/utils/supabase";

export type PossibleStart = { year: number; week: number; managerId: number };

/**
 * Lineups with an unknown starter who may have been this player. Nobody gets
 * those points, so the player's totals may be missing them.
 */
export async function possibleStarts(playerId: number, season?: number) {
  let query = supabase
    .from("lineup_entry")
    .select("week, team!inner(year, manager)")
    .eq("certainty", "unknown")
    .contains("options", JSON.stringify([{ player_id: playerId }]));
  if (season !== undefined) query = query.eq("team.year", season);
  const [listed, known] = await Promise.all([
    query,
    supabase.from("lineup_entry").select("week, team!inner(year)").eq("player_id", playerId).eq("is_starter", true),
  ]);
  const failed = listed.error ?? known.error;
  if (failed || !listed.data) return { data: null, error: failed };
  // Someone known to have started that week can't have started for another team too.
  const knownWeeks = new Set((known.data ?? []).map(({ week, team }) => `${team?.year}-${week}`));

  const games = new Map<string, PossibleStart>();
  for (const { week, team } of listed.data) {
    if (team && !knownWeeks.has(`${team.year}-${week}`)) games.set(`${team.year}-${week}-${team.manager}`, { year: team.year, week, managerId: team.manager });
  }
  return { data: [...games.values()].sort((a, b) => a.year - b.year || a.week - b.week), error: null };
}
