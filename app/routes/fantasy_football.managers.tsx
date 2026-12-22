import type { LoaderFunctionArgs } from "@remix-run/node";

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
import { useFootballContext, type FantasyShellHandle } from "~/routes/fantasy_football";
import { fantasyPaths } from "~/utils/fantasy/paths";

export const handle: FantasyShellHandle = { pageHeader: true };

export const loader = async ({ request }: LoaderFunctionArgs) => ({
  preview: await getPreview(request, "league"),
});

export const meta = previewMeta("Managers | Fantasy Football");

export default function Managers() {
  const { allTime } = useFootballContext();
  const { fullName, hasError } = useFantasyLeague();
  const byName = [...allTime].sort((a, b) => a.name.localeCompare(b.name));
  const groups = [
    { title: "In the league now", managers: byName.filter((manager) => manager.is_active) },
    { title: "Former managers", managers: byName.filter((manager) => !manager.is_active) },
  ];

  return (
    <>
      <FantasyPageHeader section="managers" eyebrow="Since 2011" title="Managers" />
      <FantasyPageMain>
        {hasError ? <ErrorState message="The managers could not be loaded." /> : null}
        {groups.filter(({ managers }) => managers.length).map(({ title, managers }) => (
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
