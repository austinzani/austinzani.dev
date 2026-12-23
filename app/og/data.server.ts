import supabase from "~/utils/supabase";
import { formatTeamPoints } from "~/utils/fantasy/labels";
import { shortNameLookup } from "./names";

type Manager = { id: number; name: string };

let managerCache: { at: number; managers: Manager[] } | null = null;
const MANAGER_TTL_MS = 10 * 60 * 1000;

export async function getManagers(): Promise<Manager[]> {
  if (managerCache && Date.now() - managerCache.at < MANAGER_TTL_MS) return managerCache.managers;
  const { data } = await supabase.from("manager").select("id, name");
  const managers = data ?? [];
  if (managers.length) managerCache = { at: Date.now(), managers };
  return managers;
}

/** League-wide short names: "Aaron", "Andrew F.". */
export async function getShortName() {
  const managers = await getManagers();
  return shortNameLookup(managers.map((manager) => manager.name));
}

export async function getSeasons() {
  const { data } = await supabase.from("season").select("*").order("year", { ascending: false });
  return data ?? [];
}

export function intParam(params: URLSearchParams, key: string): number | null {
  const value = parseInt(params.get(key) ?? "", 10);
  return Number.isFinite(value) && value > 0 ? value : null;
}

export const formatScore = (value: number | null | undefined, year: number) =>
  value === null || value === undefined ? "—" : formatTeamPoints(value, year);

/** A team's saved image, by manager. The original file, because the image renderer can't draw the pages' WebP copy. */
export async function getTeamImages(year: number, managerIds: readonly (number | null)[]) {
  const { data } = await supabase
    .from("team")
    .select("manager, logo_original_path")
    .eq("year", year)
    .in("manager", managerIds.filter((id): id is number => id !== null));
  return (managerId: number | null) => {
    const path = data?.find((team) => team.manager === managerId)?.logo_original_path;
    return path ? supabase.storage.from("fantasy-images").getPublicUrl(path).data.publicUrl : null;
  };
}
