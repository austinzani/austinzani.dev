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
  FilterMenu,
  ListRow,
  ManagerCircle,
  PillButton,
  SortChips,
  StatGrid,
  TextLink,
  TradeLines,
  ViewBar,
  ViewTabs,
  cardClass,
  useFantasyLeague,
  useOpenCard,
  ValueWithNote,
  useUrlChoice,
} from "~/components/FantasyParts";
import { getPreview } from "~/og/index.server";
import { previewMeta } from "~/og/meta";
import { useFootballContext, type FantasyShellHandle } from "~/routes/fantasy_football";
import {
  formatCount,
  pointsVsAverage,
  recordCards,
  sortStandings,
  standingNumbers,
  standingSorts,
  standingSortValues,
  standingSummary,
  statsModeOptions,
  statsModes,
  titleYears,
  winLossRecord,
  type LeagueRecord,
  type LeagueStanding,
  type StatsMode,
} from "~/utils/fantasy/league-home";
import { isInTrade, readAllTrades, summarizeTrade, type TradeRow, type TradeSummary } from "~/utils/fantasy/moves";
import { formatPoints } from "~/utils/fantasy/labels";
import { fantasyPaths } from "~/utils/fantasy/paths";
import supabase from "~/utils/supabase";

export const handle: FantasyShellHandle = { pageHeader: true };

const TRADES_SHOWN = 4;

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const [preview, standings, records, adjustedRecords, scale, trades, seasons] = await Promise.all([
    getPreview(request, "league"),
    supabase.rpc("league_standings"),
    supabase.rpc("league_records"),
    supabase.rpc("league_records", { adjusted: true }),
    supabase.from("season_scale").select("scaled_to_year").limit(1).maybeSingle(),
    supabase.rpc("trade_history"),
    supabase.from("season").select("year, regular_season_weeks, total_weeks"),
  ]);
  const error = [standings, records, adjustedRecords, scale, trades, seasons].find((result) => result.error)?.error;
  if (error) console.error("League home could not be loaded:", error.message);

  const weeks = new Map((seasons.data ?? []).map((row) => [row.year, row.total_weeks ?? row.regular_season_weeks + 3]));
  // Names only decide which side of a trade comes first, which the one-line version doesn't show.
  const allTrades = readAllTrades((trades.data ?? []) as (TradeRow & { year: number })[], weeks, String);
  const latestTrades: Record<number, TradeSummary[]> = Object.fromEntries(
    (standings.data ?? []).map(({ id }) => [
      id,
      allTrades
        .filter((trade) => isInTrade(trade, id))
        .slice(0, TRADES_SHOWN)
        .map((trade) => summarizeTrade(trade, trade.year, id)),
    ])
  );
  return {
    preview,
    hasError: Boolean(error),
    standings: standings.data ?? [],
    records: { scored: records.data ?? [], adjusted: adjustedRecords.data ?? [] },
    scoringYear: scale.data?.scaled_to_year ?? null,
    latestTrades,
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

function StandingStats({ manager, mode }: { manager: LeagueStanding; mode: StatsMode }) {
  const numbers = standingNumbers(manager, mode);
  const isAdjusted = mode === "adjusted";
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
          value: isAdjusted
            ? formatCount(numbers.playoffs, mode)
            : `${manager.playoff_trips} of ${manager.total_seasons}`,
          phoneOnly: true,
        },
        { label: "Vs average", value: pointsVsAverage(numbers.points), phoneOnly: true },
        { label: "High weeks", value: formatCount(numbers.highWeeks, mode), phoneOnly: true },
        { label: "Low weeks", value: formatCount(numbers.lowWeeks, mode), phoneOnly: true },
        { label: "Avg pickups", value: formatPoints(manager.pickups_per_season), phoneOnly: true },
        { label: "Trades", value: formatCount(numbers.trades, mode) },
        { label: "Titles", value: isAdjusted ? formatCount(numbers.titles, mode) : titleYears(manager) },
      ]}
    />
  );
}

/** A manager's latest trades, for the list sorted by trades. */
function LatestTrades({ manager, trades }: { manager: LeagueStanding; trades: TradeSummary[] }) {
  const { shortName } = useFantasyLeague();
  const page = `${shortName(manager.id)}'s page`;
  if (!manager.trades) {
    return (
      <>
        <p className="text-sm">No trades yet.</p>
        <TextLink to={fantasyPaths.manager(manager.id)}>Open manager page</TextLink>
      </>
    );
  }
  return (
    <>
      {trades.length ? (
        <TradeLines managerId={manager.id} trades={trades} />
      ) : (
        <p className="text-sm">Only the number of trades was saved before 2018.</p>
      )}
      <TextLink to={fantasyPaths.managerTrades(manager.id)}>
        {trades.length ? `See all ${manager.trades} on ${page}` : `See ${manager.trades} by year on ${page}`}
      </TextLink>
    </>
  );
}

type StandingsProps = {
  standings: LeagueStanding[];
  latestTrades: Record<number, TradeSummary[]>;
  mode: StatsMode;
  scoringYear: number | null;
};

function Standings({ standings, latestTrades, mode, scoringYear }: StandingsProps) {
  const { fullName } = useFantasyLeague();
  const [sort, setSort] = useUrlChoice("sort", standingSortValues);
  const current = sortStandings(standings.filter((manager) => manager.is_active), sort, mode);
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
          const { value, detail } = standingSummary(manager, sort, mode, scoringYear);
          const numbers = standingNumbers(manager, mode);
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
                { label: "Titles", value: formatCount(numbers.titles, mode) },
                { label: "Playoffs", value: formatCount(numbers.playoffs, mode) },
                { label: "Vs average", value: pointsVsAverage(numbers.points) },
                { label: "High", value: formatCount(numbers.highWeeks, mode) },
                { label: "Low", value: formatCount(numbers.lowWeeks, mode) },
                { label: "Pickups", value: formatPoints(manager.pickups_per_season) },
              ]}
              value={value}
            >
              {sort === "trades" ? (
                <LatestTrades manager={manager} trades={latestTrades[manager.id] ?? []} />
              ) : (
                <>
                  <StandingStats manager={manager} mode={mode} />
                  <TextLink to={fantasyPaths.manager(manager.id)}>Open manager page</TextLink>
                </>
              )}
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

function Records({ records, mode }: { records: LeagueRecord[]; mode: StatsMode }) {
  const { shortName } = useFantasyLeague();
  const openCard = useOpenCard("highest_score");
  const groups = [
    {
      title: "Game records",
      note: `Playoff games count.${mode === "adjusted" ? " Scored is the real number." : ""}`,
      cards: recordCards(records, "game", shortName, mode),
    },
    {
      title: "Win margin",
      note: "How much a manager won or lost by in an average regular season game. Career needs three seasons.",
      cards: recordCards(records, "margin", shortName, mode),
    },
    {
      title: "Manager records",
      note: "Current managers.",
      cards: recordCards(records, "manager", shortName, mode),
    },
  ];

  return groups.map(({ title, note, cards }) => (
    <FantasySection key={title} title={title} note={note}>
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
              title={shortName(first.managerId)}
              subtitle={first.detail}
              value={<ValueWithNote value={first.value} note={first.valueNote} />}
            >
              {/* The padding is the width of the card's arrow, so every number lines up. */}
              <div className="-my-3 [&>div:last-child]:border-b-0 [&>div]:pr-[25px]">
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
                    title={shortName(entry.managerId)}
                    subtitle={entry.detail}
                    value={<ValueWithNote value={entry.value} note={entry.valueNote} />}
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
  const { standings, records, scoringYear, latestTrades, hasError } = useLoaderData<typeof loader>();
  const { years: seasons, latestChampionFirstName } = useFootballContext();
  const { hasError: hasLeagueError } = useFantasyLeague();
  const [view, setView] = useUrlChoice("view", ["standings", "records"]);
  const [mode, setMode] = useUrlChoice("stats", statsModes);
  const scaled = `scaled to ${scoringYear ?? "the latest"} scoring`;
  const descriptions: Record<StatsMode, string> = {
    scored: "Totals and points exactly as they happened.",
    adjusted: `Totals per season, points ${scaled}. Fairer to older seasons and newer managers.`,
  };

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
            <ViewBar
              // Both views fit side by side on a wide screen, so there's nothing to pick.
              tabs={
                <div className="wider:hidden">
                  <ViewTabs label="Show" options={views} value={view} onChange={setView} />
                </div>
              }
              filters={
                <FilterMenu
                  settings={[
                    {
                      label: "Stats",
                      options: statsModeOptions.map((option) => ({ ...option, description: descriptions[option.value] })),
                      value: mode,
                      onChange: setMode,
                    },
                  ]}
                />
              }
              note={mode === "adjusted" ? `Totals are per season. Points are ${scaled}.` : undefined}
            />
            <div className="wider:grid wider:grid-cols-[minmax(0,1.65fr)_minmax(0,1fr)] wider:items-start wider:gap-11">
              <div className={view === "standings" ? "" : "hidden wider:block"}>
                <Standings
                  standings={standings}
                  latestTrades={latestTrades}
                  mode={mode}
                  scoringYear={scoringYear}
                />
              </div>
              <div
                className={`${view === "records" ? "flex" : "hidden wider:flex"} min-w-0 flex-col gap-[30px]`}
              >
                <Records records={records[mode]} mode={mode} />
              </div>
            </div>
          </>
        )}
      </FantasyPageMain>
    </>
  );
}
