import { useRouteLoaderData } from "@remix-run/react";
import { useMemo } from "react";
import { managerName, shortManagerNames } from "~/utils/fantasy/labels";

type LeagueData = {
  error: unknown;
  managers: { id: number; name: string }[];
  years: { key: string }[];
  isMember: boolean;
  imageBaseUrl: string;
};

/** League-wide facts the fantasy layout already loaded, for any page under it. */
export function useFantasyLeague() {
  const data = useRouteLoaderData("routes/fantasy_football") as LeagueData | undefined;

  return useMemo(() => {
    const managers = data?.managers ?? [];
    const fullNames = Object.fromEntries(managers.map(({ id, name }) => [id, managerName(name)]));
    const shortNames = shortManagerNames(managers);
    const newestSeason = Number(data?.years.find((year) => year.key !== "all_time")?.key);

    return {
      /** True when the league's data couldn't be loaded, so names and lists are empty. */
      hasError: !data || Boolean(data.error),
      isMember: data?.isMember ?? false,
      /** The newest season there is, finished or not. */
      latestSeason: newestSeason || null,
      /** "Sam Jones" */
      fullName: (managerId: number): string => fullNames[managerId] ?? "Unknown manager",
      /** "Sam", or "Pat S" where two managers share a first name. */
      shortName: (managerId: number): string => shortNames[managerId] ?? "Unknown manager",
      /** Turns a logo_path or headshot_path from the database into a URL. */
      imageUrl: (path: string | null | undefined) =>
        path && data ? `${data.imageBaseUrl}${path}` : null,
    };
  }, [data]);
}
