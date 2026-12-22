import type { LoaderFunctionArgs } from "@remix-run/node";
import type { ShouldRevalidateFunction } from "@remix-run/react";
import { useLoaderData } from "@remix-run/react";
import { useId, useState } from "react";

import ErrorState from "~/components/ErrorState";
import {
  ExpandableCard,
  FantasyPageHeader,
  FantasyPageMain,
  FantasySection,
  ListRow,
  ManagerCircle,
  PillButton,
  SortChips,
  StatGrid,
  TextLink,
  TwoWaySwitch,
  cardClass,
  useFantasyLeague,
  useOpenCard,
  useUrlChoice,
} from "~/components/FantasyParts";
import { getPreview } from "~/og/index.server";
import { previewMeta } from "~/og/meta";
import { useFootballContext, type FantasyShellHandle } from "~/routes/fantasy_football";
import {
  pointsVsAverage,
  recordCards,
  sortStandings,
  standingSorts,
  standingSortValues,
  standingSummary,
  titleYears,
  winLossRecord,
  type LeagueRecord,
  type LeagueStanding,
} from "~/utils/fantasy/league-home";
import { formatPoints } from "~/utils/fantasy/labels";
import { fantasyPaths } from "~/utils/fantasy/paths";
import supabase from "~/utils/supabase";

export const handle: FantasyShellHandle = { pageHeader: true };

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const [preview, standings, records] = await Promise.all([
    getPreview(request, "league"),
    supabase.rpc("league_standings"),
    supabase.rpc("league_records"),
  ]);
  const error = standings.error ?? records.error;
  if (error) console.error("League home could not be loaded:", error.message);
  return {
    preview,
    hasError: Boolean(error),
    standings: standings.data ?? [],
    records: records.data ?? [],
  };
};

export const meta = previewMeta();

// Sort and view only change what's shown, so they don't need new data.
export const shouldRevalidate: ShouldRevalidateFunction = ({
  currentUrl,
  nextUrl,
  defaultShouldRevalidate,
}) =>
  currentUrl.pathname === nextUrl.pathname && currentUrl.search !== nextUrl.search
    ? false
    : defaultShouldRevalidate;

const views = [
  { value: "standings", label: "Standings" },
  { value: "records", label: "Records" },
] as const;

function StandingStats({ manager }: { manager: LeagueStanding }) {
  return (
    <StatGrid
      columns={6}
      stats={[
        {
          label: "Record",
          value: winLossRecord(manager.total_games, manager.total_wins, manager.total_ties),
          phoneOnly: true,
        },
        { label: "Playoff games", value: winLossRecord(manager.playoff_games, manager.playoff_wins) },
        {
          label: "Playoffs",
          value: `${manager.playoff_trips} of ${manager.total_seasons}`,
          phoneOnly: true,
        },
        { label: "Vs average", value: pointsVsAverage(manager.points_vs_average), phoneOnly: true },
        { label: "High weeks", value: manager.high_point_weeks, phoneOnly: true },
        { label: "Low weeks", value: manager.low_point_weeks, phoneOnly: true },
        { label: "Avg pickups", value: formatPoints(manager.pickups_per_season), phoneOnly: true },
        { label: "Trades", value: manager.trades },
        { label: "Titles", value: titleYears(manager) },
      ]}
    />
  );
}

function Standings({ standings }: { standings: LeagueStanding[] }) {
  const { fullName } = useFantasyLeague();
  const [sort, setSort] = useUrlChoice("sort", standingSortValues);
  const current = sortStandings(standings.filter((manager) => manager.is_active), sort);
  const former = standings
    .filter((manager) => !manager.is_active)
    .sort((a, b) => a.name.localeCompare(b.name));
  const openCard = useOpenCard(current[0]?.id);
  const [showFormer, setShowFormer] = useState(false);
  const formerId = useId();

  return (
    <FantasySection title="All-time standings">
      <SortChips label="Sort managers by" options={standingSorts} value={sort} onChange={setSort} />
      <div className="flex flex-col gap-2">
        {current.map((manager, index) => {
          const { value, detail } = standingSummary(manager, sort);
          return (
            <ExpandableCard
              key={manager.id}
              {...openCard(manager.id)}
              rank={index + 1}
              media={<ManagerCircle manager={manager} scope="all-time" />}
              title={fullName(manager.id)}
              subtitle={<span className="wide:hidden">{detail}</span>}
              stats={[
                {
                  label: "Record",
                  value: winLossRecord(manager.total_games, manager.total_wins, manager.total_ties),
                },
                { label: "Titles", value: manager.title_years.length },
                { label: "Playoffs", value: manager.playoff_trips },
                { label: "Vs average", value: pointsVsAverage(manager.points_vs_average) },
                { label: "High", value: manager.high_point_weeks },
                { label: "Low", value: manager.low_point_weeks },
                { label: "Pickups", value: formatPoints(manager.pickups_per_season) },
              ]}
              value={value}
            >
              <StandingStats manager={manager} />
              <TextLink to={fantasyPaths.manager(manager.id)}>Open manager page</TextLink>
            </ExpandableCard>
          );
        })}
      </div>
      {former.length ? (
        <>
          <PillButton
            aria-expanded={showFormer}
            aria-controls={formerId}
            onClick={() => setShowFormer((isShown) => !isShown)}
          >
            {showFormer ? "Hide" : "Show"} {former.length} former manager{former.length === 1 ? "" : "s"}
          </PillButton>
          <div id={formerId} hidden={!showFormer}>
            <div className={`${cardClass} px-3.5 [&>a:last-child]:border-b-0`}>
              {former.map((manager) => (
                <ListRow
                  key={manager.id}
                  to={fantasyPaths.manager(manager.id)}
                  media={<ManagerCircle manager={manager} scope="all-time" />}
                  title={fullName(manager.id)}
                  value={winLossRecord(manager.total_games, manager.total_wins, manager.total_ties)}
                  showArrow
                />
              ))}
            </div>
          </div>
        </>
      ) : null}
    </FantasySection>
  );
}

function Records({ records }: { records: LeagueRecord[] }) {
  const { fullName, shortName } = useFantasyLeague();
  const openCard = useOpenCard("highest_score");
  const groups = [
    { title: "Game records", cards: recordCards(records, "game", shortName) },
    { title: "Manager records", cards: recordCards(records, "manager", shortName) },
  ];

  return groups.map(({ title, cards }) => (
    <FantasySection key={title} title={title}>
      <div className="grid grid-cols-1 items-start gap-2 wide:grid-cols-2 wider:grid-cols-1">
        {cards.map((card) => {
          const [first, ...rest] = card.entries;
          return (
            <ExpandableCard
              key={card.key}
              {...openCard(card.key)}
              label={card.title}
              media={
                <ManagerCircle
                  manager={{ id: first.managerId, name: first.managerName }}
                  scope="all-time"
                />
              }
              title={fullName(first.managerId)}
              subtitle={first.detail}
              value={first.value}
            >
              <div className="-my-3 [&>div:last-child]:border-b-0">
                {rest.map((entry) => (
                  <ListRow
                    key={entry.place}
                    rank={entry.place}
                    media={
                      <ManagerCircle
                        manager={{ id: entry.managerId, name: entry.managerName }}
                        scope="all-time"
                      />
                    }
                    title={fullName(entry.managerId)}
                    subtitle={entry.detail}
                    value={entry.value}
                  />
                ))}
              </div>
            </ExpandableCard>
          );
        })}
      </div>
    </FantasySection>
  ));
}

export default function LeagueHome() {
  const { standings, records, hasError } = useLoaderData<typeof loader>();
  const { years, latestChampionFirstName } = useFootballContext();
  const { hasError: hasLeagueError } = useFantasyLeague();
  const [view, setView] = useUrlChoice("view", ["standings", "records"]);
  const seasons = years.map((year) => Number(year.key)).filter(Boolean);

  return (
    <>
      <FantasyPageHeader
        section="league"
        eyebrow={seasons.length ? `Since ${Math.min(...seasons)} · ${seasons.length} seasons` : undefined}
        title={latestChampionFirstName ? `${latestChampionFirstName}'s League to Lose` : "The League"}
      />
      <FantasyPageMain>
        {hasError || hasLeagueError ? (
          <ErrorState message="The standings and records could not be loaded." />
        ) : (
          <>
            <div className="wider:hidden">
              <TwoWaySwitch label="Show" options={views} value={view} onChange={setView} />
            </div>
            <div className="wider:grid wider:grid-cols-[minmax(0,1.65fr)_minmax(0,1fr)] wider:items-start wider:gap-11">
              <div className={view === "standings" ? "" : "hidden wider:block"}>
                <Standings standings={standings} />
              </div>
              <div
                className={`${view === "records" ? "flex" : "hidden wider:flex"} min-w-0 flex-col gap-[30px]`}
              >
                <Records records={records} />
              </div>
            </div>
          </>
        )}
      </FantasyPageMain>
    </>
  );
}
