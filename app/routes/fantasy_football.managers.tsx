import type { LoaderFunctionArgs } from "@remix-run/node";
import { useLoaderData } from "@remix-run/react";

import ErrorState from "~/components/ErrorState";
import {
  FantasyPageHeader,
  FantasyPageMain,
  FantasySection,
  ListRow,
  ManagerCircle,
  useFantasyLeague,
} from "~/components/FantasyParts";
import { getPreview } from "~/og/index.server";
import { previewMeta } from "~/og/meta";
import type { FantasyShellHandle } from "~/routes/fantasy_football";
import { fantasyPaths } from "~/utils/fantasy/paths";
import supabase from "~/utils/supabase";

export const handle: FantasyShellHandle = { pageHeader: true };

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const [preview, managers] = await Promise.all([getPreview(request, "league"), supabase.rpc("all_time")]);
  if (managers.error) console.error("Managers could not be loaded:", managers.error.message);
  return {
    preview,
    managers: (managers.data ?? []).map(({ id, name, is_active, total_seasons }) => ({ id, name, is_active, total_seasons })),
    hasError: Boolean(managers.error),
  };
};

export const meta = previewMeta("Managers | Fantasy Football");

export default function Managers() {
  const { managers, hasError } = useLoaderData<typeof loader>();
  const { fullName, hasError: hasLeagueError } = useFantasyLeague();
  const isBroken = hasError || hasLeagueError;
  const byName = [...managers].sort((a, b) => a.name.localeCompare(b.name));
  const groups = [
    { title: "In the league now", managers: byName.filter((manager) => manager.is_active) },
    { title: "Former managers", managers: byName.filter((manager) => !manager.is_active) },
  ];

  return (
    <>
      <FantasyPageHeader section="managers" eyebrow="Since 2011" title="Managers" />
      <FantasyPageMain>
        {isBroken ? <ErrorState message="The managers could not be loaded." /> : null}
        {groups.filter(({ managers }) => !isBroken && managers.length).map(({ title, managers }) => (
          <FantasySection key={title} title={title}>
            <div className="grid gap-x-10 wide:grid-cols-2 wider:grid-cols-3">
              {managers.map((manager) => (
                <ListRow
                  key={manager.id}
                  to={fantasyPaths.manager(manager.id)}
                  media={<ManagerCircle manager={manager} scope="all-time" />}
                  title={fullName(manager.id)}
                  subtitle={`${manager.total_seasons} season${manager.total_seasons === 1 ? "" : "s"}`}
                  showArrow
                />
              ))}
            </div>
          </FantasySection>
        ))}
      </FantasyPageMain>
    </>
  );
}
