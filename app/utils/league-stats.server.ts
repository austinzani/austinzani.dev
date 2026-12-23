import supabase from "~/utils/supabase";

/**
 * Fetches the shared Fantasy Football summary used by the league shell and Home.
 */
async function getLeagueStats() {
  const [managers, seasons] = await Promise.all([
    supabase.from("manager").select("id, name"),
    supabase.from("season").select("year, champ").order("year", { ascending: false }),
  ]);

  const error = managers.error || seasons.error;
  if (error) {
    return {
      error,
      managers: [],
      years: [],
      seasonCount: 0,
      latestChampionFirstName: null,
      latestChampionYear: null,
    };
  }

  // The current season has no champion yet.
  const latestChamp = seasons.data.find((season) => season.champ !== null);
  const latestChampManager = latestChamp
    ? managers.data.find((manager) => manager.id === latestChamp.champ)
    : null;
  const rawFirstName = latestChampManager?.name?.trim().split(/\s+/)[0] ?? null;
  const latestChampionFirstName = rawFirstName
    ? rawFirstName.charAt(0).toUpperCase() + rawFirstName.slice(1)
    : null;

  return {
    error: null,
    managers: managers.data,
    years: seasons.data.map(({ year }) => year),
    seasonCount: seasons.data.length,
    latestChampionFirstName,
    latestChampionYear: latestChamp?.year ?? null,
  };
}

export { getLeagueStats };
