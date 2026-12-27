import type { LoaderFunctionArgs, MetaFunction } from "@remix-run/node";
import type { ShouldRevalidateFunction } from "@remix-run/react";
import { isRouteErrorResponse, useLoaderData, useRouteError, useSearchParams } from "@remix-run/react";
import { useEffect, useId, useRef, useState } from "react";

import ErrorState from "~/components/ErrorState";
import {
  ExpandableCard,
  FantasyPageHeader,
  FantasyPageMain,
  FantasySection,
  FinishBadge,
  KeyValueList,
  ListRow,
  ManagerCircle,
  Note,
  PillButton,
  PlayerName,
  PlayerPhoto,
  PlayerRow,
  SortChips,
  StatGrid,
  SummaryFacts,
  TextLink,
  TradeSides,
  labelClass,
  useFantasyLeague,
  useOpenCard,
  useUrlChoice,
} from "~/components/FantasyParts";
import { getPreview } from "~/og/index.server";
import { previewMeta } from "~/og/meta";
import type { FantasyShellHandle } from "~/routes/fantasy_football";
import { finishLabel, formatPoints, formatTeamPoints, numberWord } from "~/utils/fantasy/labels";
import { count, pointsVsAverage, winLossRecord } from "~/utils/fantasy/league-home";
import {
  managerEyebrow,
  managerFacts,
  managerSeasons,
  managerSubtitle,
  opponentRecords,
  opponentSorts,
  opponentSortValues,
  sortOpponents,
  winPercent,
  type ManagerSeason,
  type Opponent,
} from "~/utils/fantasy/manager-page";
import {
  FIRST_YEAR_WITH_MOVES,
  isInTrade,
  readAllTrades,
  summarizeTrade,
  tradeText,
  type TradeRow,
} from "~/utils/fantasy/moves";
import { fantasyPaths } from "~/utils/fantasy/paths";
import supabase from "~/utils/supabase";

export const handle: FantasyShellHandle = { pageHeader: true };

const SEASONS_SHOWN = 10;
const TRADES_SHOWN = 5;
const MORE_TRADES = 10;

type PlayerSeason = { year: number; finish: number | null };

export const loader = async ({ params, request }: LoaderFunctionArgs) => {
  const idText = params.id ?? "";
  if (!/^\d{1,9}$/.test(idText)) throw new Response("No such manager", { status: 404 });
  const id = Number(idText);

  const [preview, standings, seasons, teams, games, bestPlayers, topPlayers, unknownStarts, trades, leagueSeasons] = await Promise.all([
    getPreview(request, "manager", { id }),
    supabase.rpc("league_standings"),
    supabase.rpc("manager_seasons", { manager_id: id }),
    supabase
      .from("team_season")
      .select("year, points_per_game, league_points_per_game, playoff_result, place, is_toilet_bowl_loser, trades")
      .eq("manager_id", id),
    supabase
      .from("manager_game")
      .select("year, opponent_id, points_for, won, tied, is_regular_season, is_playoff_game, is_bye_week, is_toilet_bowl")
      .eq("manager_id", id),
    supabase.rpc("team_top_players", { manager_id: id, top_count: 1 }),
    supabase.rpc("manager_top_players", { manager_id: id }),
    supabase
      .from("lineup_entry")
      .select("team!inner(year, manager)")
      .eq("team.manager", id)
      .eq("is_starter", true)
      .eq("certainty", "unknown"),
    supabase.rpc("trade_history"),
    supabase.from("season").select("year, regular_season_weeks, total_weeks"),
  ]);
  const manager = standings.data?.find((row) => row.id === id);
  if (standings.data && !manager) throw new Response("No such manager", { status: 404 });

  const error = [standings, seasons, teams, games, bestPlayers, topPlayers, unknownStarts, trades, leagueSeasons].find(
    (result) => result.error
  )?.error;
  if (error) console.error(`Manager ${id} could not be loaded:`, error.message);
  if (error || !manager) return { preview, id, data: null };

  const activeIds = new Set((standings.data ?? []).filter((row) => row.is_active).map((row) => row.id));
  const unknownByYear: Record<number, number> = {};
  for (const { team } of unknownStarts.data ?? []) {
    if (team) unknownByYear[team.year] = (unknownByYear[team.year] ?? 0) + 1;
  }
  const weeks = new Map(
    (leagueSeasons.data ?? []).map((row) => [row.year, row.total_weeks ?? row.regular_season_weeks + 3])
  );
  const names = new Map((standings.data ?? []).map((row) => [row.id, row.name]));
  const allTrades = readAllTrades(
    (trades.data ?? []) as (TradeRow & { year: number })[],
    weeks,
    (managerId) => names.get(managerId) ?? ""
  );
  return {
    preview,
    id,
    data: {
      manager,
      facts: managerFacts(manager, teams.data ?? []),
      seasons: managerSeasons(seasons.data ?? [], teams.data ?? [], games.data ?? []),
      opponents: opponentRecords(games.data ?? [], activeIds),
      bestPlayers: bestPlayers.data ?? [],
      topPlayers: topPlayers.data ?? [],
      unknownByYear,
      trades: allTrades
        .filter((trade) => isInTrade(trade, id))
        // Their own side comes first.
        .map((trade) => ({
          ...trade,
          sides: [...trade.sides].sort((a, b) => Number(b.managerId === id) - Number(a.managerId === id)),
        })),
      oldTrades: (teams.data ?? [])
        .flatMap(({ year, trades: total }) =>
          year !== null && year < FIRST_YEAR_WITH_MOVES && total ? [{ year, total }] : []
        )
        .sort((a, b) => b.year - a.year),
    },
  };
};

const managerMeta = previewMeta();
export const meta: MetaFunction<typeof loader> = (args) =>
  args.data ? managerMeta(args) : [{ title: "Manager not found" }];

// Sorting opponents only changes the order of what's shown.
export const shouldRevalidate: ShouldRevalidateFunction = ({ currentUrl, nextUrl, defaultShouldRevalidate }) =>
  currentUrl.pathname === nextUrl.pathname && currentUrl.search !== nextUrl.search ? false : defaultShouldRevalidate;

type ManagerData = NonNullable<ReturnType<typeof useLoaderData<typeof loader>>["data"]>;

function SeasonDetails({ season, data }: { season: ManagerSeason; data: ManagerData }) {
  const { year } = season;
  const player = data.bestPlayers.find((row) => row.year === year);
  const unknown = data.unknownByYear[year] ?? 0;
  return (
    <>
      {season.games ? (
        <StatGrid
          stats={[
            { label: "Points for", value: formatTeamPoints(season.pointsFor, year) },
            { label: "Against", value: formatTeamPoints(season.pointsAgainst, year) },
            { label: "A game", value: season.pointsPerGame === null ? "-" : formatPoints(season.pointsPerGame) },
            { label: "Vs average", value: pointsVsAverage(season.vsAverage) },
            { label: "High weeks", value: season.highWeeks },
            { label: "Low weeks", value: season.lowWeeks },
          ]}
        />
      ) : null}
      <div>
        <h3 className={labelClass}>Best player</h3>
        {player ? (
          <div className="[&>a]:border-b-0">
            <ListRow
              to={fantasyPaths.player(player.player_id, year)}
              media={<PlayerPhoto player={{ position: player.position, headshotPath: player.headshot_path }} />}
              title={
                <PlayerName
                  player={{ name: player.player_name, position: player.position, nflTeam: player.nfl_team }}
                />
              }
              subtitle={`${formatPoints(player.start_points)} as a starter`}
              badge={<FinishBadge position={player.position} finish={player.finish} />}
            />
          </div>
        ) : (
          <p className="pt-2 text-sm">No starters are saved for this season.</p>
        )}
        {unknown ? (
          <p className="text-[13px] leading-[1.4] text-ink-muted">
            We don't know who filled {numberWord(unknown)} of this team's starting spots, so those points aren't
            counted for anyone.
          </p>
        ) : null}
      </div>
      <div className="flex flex-wrap gap-x-[22px]">
        <TextLink to={fantasyPaths.season(year)}>Season</TextLink>
        <TextLink to={fantasyPaths.draft(year, { managerId: data.manager.id })}>Draft</TextLink>
        <TextLink to={fantasyPaths.moves(year)}>Moves</TextLink>
      </div>
    </>
  );
}

function Seasons({ data }: { data: ManagerData }) {
  const { manager, seasons } = data;
  const [showAll, setShowAll] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);
  const openCard = useOpenCard((seasons.find((season) => season.isComplete) ?? seasons[0])?.year);
  const left = seasons.length - SEASONS_SHOWN;

  // The button goes away once pressed, so keyboard focus moves to the first season it added.
  useEffect(() => {
    if (showAll) listRef.current?.children[SEASONS_SHOWN]?.querySelector("button")?.focus({ preventScroll: true });
  }, [showAll]);

  return (
    <FantasySection title="Seasons">
      {seasons.length ? null : <Note>No seasons yet.</Note>}
      <div ref={listRef} className="flex flex-col gap-2">
        {(showAll ? seasons : seasons.slice(0, SEASONS_SHOWN)).map((season) => (
          <ExpandableCard
            key={season.year}
            {...openCard(season.year)}
            lead={season.year}
            media={
              <ManagerCircle
                manager={{ id: manager.id, name: manager.name, logoPath: season.logoPath }}
                scope="season"
              />
            }
            title={season.teamName}
            subtitle={season.isChampion ? undefined : season.result}
            highlight={season.isChampion ? season.result : undefined}
            stats={
              season.pointsPerGame === null
                ? undefined
                : [
                    { label: "A game", value: formatPoints(season.pointsPerGame) },
                    { label: "Vs average", value: pointsVsAverage(season.vsAverage) },
                  ]
            }
            value={winLossRecord(season.games, season.wins, season.ties)}
          >
            <SeasonDetails season={season} data={data} />
          </ExpandableCard>
        ))}
      </div>
      {left > 0 && !showAll ? (
        <PillButton fullWidth onClick={() => setShowAll(true)}>
          Load {left} more
        </PillButton>
      ) : null}
    </FantasySection>
  );
}

function OpponentRows({ managerId, opponents }: { managerId: number; opponents: Opponent[] }) {
  const { fullName } = useFantasyLeague();
  return (
    <div>
      {opponents.map((opponent) => (
        <ListRow
          key={opponent.id}
          to={fantasyPaths.headToHead(managerId, opponent.id)}
          media={<ManagerCircle manager={{ id: opponent.id, name: fullName(opponent.id) }} scope="all-time" />}
          title={fullName(opponent.id)}
          subtitle={count(opponent.games, "game")}
          badge={<span className="shrink-0 text-[13px] text-ink-muted">{winPercent(opponent)}</span>}
          value={winLossRecord(opponent.games, opponent.wins, opponent.ties)}
          showArrow
        />
      ))}
    </div>
  );
}

function HeadToHead({ data }: { data: ManagerData }) {
  const [sort, setSort] = useUrlChoice("sort", opponentSortValues);
  const [showFormer, setShowFormer] = useState(false);
  const formerId = useId();
  const opponents = sortOpponents(data.opponents, sort);
  const current = opponents.filter((opponent) => opponent.isActive);
  const former = opponents.filter((opponent) => !opponent.isActive);

  return (
    <FantasySection
      title="Head to head"
      note={opponents.length ? "Counts every game, including playoff, consolation and Toilet Bowl games." : undefined}
    >
      {opponents.length ? (
        <SortChips label="Sort opponents by" options={opponentSorts} value={sort} onChange={setSort} />
      ) : (
        <Note>No games yet.</Note>
      )}
      <OpponentRows managerId={data.manager.id} opponents={current} />
      {former.length ? (
        <>
          <PillButton
            aria-expanded={showFormer}
            aria-controls={formerId}
            onClick={() => setShowFormer((isShown) => !isShown)}
          >
            {showFormer ? "Hide" : "Show"} {count(former.length, "former manager")}
          </PillButton>
          <div id={formerId} hidden={!showFormer}>
            <OpponentRows managerId={data.manager.id} opponents={former} />
          </div>
        </>
      ) : null}
    </FantasySection>
  );
}

function TopPlayers({ data }: { data: ManagerData }) {
  const { shortName } = useFantasyLeague();
  const name = shortName(data.manager.id);
  const unknown = Object.values(data.unknownByYear).reduce((sum, starts) => sum + starts, 0);
  return (
    <FantasySection
      title="Top players"
      note={`Points as a starter for ${name}.${
        unknown
          ? ` We don't know who filled ${numberWord(unknown)} of ${name}'s starting spots, so those points aren't counted.`
          : ""
      }`}
    >
      {data.topPlayers.length ? (
        <div>
          {data.topPlayers.map((player) => (
            <PlayerRow
              key={player.player_id}
              to={fantasyPaths.player(player.player_id)}
              player={{
                name: player.player_name,
                position: player.position,
                headshotPath: player.headshot_path,
                nflTeam: player.nfl_team,
              }}
              detail={(player.seasons as PlayerSeason[])
                .map(({ year, finish }) =>
                  finish === null ? `${year}` : `${finishLabel(player.position, finish)} in ${year}`
                )
                .join(", ")}
              points={player.start_points}
              pointsNote={count(player.starts, "start")}
            />
          ))}
        </div>
      ) : (
        <Note>No starters are saved for {name} yet.</Note>
      )}
    </FantasySection>
  );
}

function Trades({ data }: { data: ManagerData }) {
  const { fullName, shortName } = useFantasyLeague();
  const { manager, trades, oldTrades } = data;
  const name = shortName(manager.id);
  const [searchParams] = useSearchParams();
  // A link from the league home can name a trade to open.
  const linked = trades.findIndex((trade) => `${trade.id}` === searchParams.get("trade"));
  const [shown, setShown] = useState(Math.max(TRADES_SHOWN, linked + 1));
  const openCard = useOpenCard(trades[Math.max(linked, 0)]?.id);
  const listRef = useRef<HTMLDivElement>(null);
  const firstNew = useRef<number | null>(null);
  const left = trades.length - shown;

  // Keyboard focus moves to the first trade the button added, since the button can go away.
  useEffect(() => {
    if (firstNew.current === null) return;
    listRef.current?.children[firstNew.current]?.querySelector("button")?.focus({ preventScroll: true });
    firstNew.current = null;
  }, [shown]);

  return (
    <div id="trades" className="scroll-mt-4">
      <FantasySection
        title="Trades"
        note={
          trades.length
            ? `The number is what ${name}'s new players scored as starters after the trade, minus what the players ${name} gave up scored for their new team. Trades with waiver money don't get one.`
            : undefined
        }
      >
        {trades.length || oldTrades.length ? null : <Note>{manager.is_active ? "No trades yet." : "No trades."}</Note>}
        <div
          className={`flex flex-col gap-[30px] ${
            trades.length && oldTrades.length
              ? "wide:grid wide:grid-cols-[minmax(0,1.65fr)_minmax(0,1fr)] wide:items-start wide:gap-11"
              : ""
          }`}
        >
          {trades.length ? (
            <div className="flex min-w-0 flex-col gap-3.5">
              <div ref={listRef} className="flex flex-col gap-2">
                {trades.slice(0, shown).map((trade) => {
                  const summary = summarizeTrade(trade, trade.year, manager.id);
                  const { label, title, got, gave } = tradeText(summary, shortName);
                  const [otherId] = summary.withIds;
                  return (
                    <ExpandableCard
                      key={trade.id}
                      {...openCard(trade.id)}
                      label={label}
                      media={<ManagerCircle manager={{ id: otherId, name: fullName(otherId) }} scope="all-time" />}
                      title={title}
                      subtitle={
                        <>
                          <span className="block">{got}</span>
                          <span className="block">{gave}</span>
                        </>
                      }
                      value={summary.net === null ? undefined : pointsVsAverage(summary.net)}
                    >
                      <TradeSides trade={trade} year={trade.year} scope="all-time" />
                    </ExpandableCard>
                  );
                })}
              </div>
              {left > 0 ? (
                <PillButton
                  fullWidth
                  onClick={() => {
                    firstNew.current = shown;
                    setShown(shown + MORE_TRADES);
                  }}
                >
                  Load {Math.min(left, MORE_TRADES)} more
                </PillButton>
              ) : null}
            </div>
          ) : null}
          {oldTrades.length ? (
            <div className="flex min-w-0 flex-col gap-2">
              <h3 className="text-base font-semibold">Before {FIRST_YEAR_WITH_MOVES}</h3>
              <p className="text-[13px] leading-[1.4] text-ink-muted">
                Only the number of trades was saved for these seasons.
              </p>
              <KeyValueList items={oldTrades.map(({ year, total }) => ({ label: year, value: count(total, "trade") }))} />
            </div>
          ) : null}
        </div>
      </FantasySection>
    </div>
  );
}

export default function Manager() {
  const { id, data } = useLoaderData<typeof loader>();
  const { fullName, hasError } = useFantasyLeague();
  if (!data || hasError) {
    return (
      <>
        <FantasyPageHeader section="managers" title={hasError ? "Manager" : fullName(id)} />
        <FantasyPageMain>
          <ErrorState message="This manager's history could not be loaded." />
        </FantasyPageMain>
      </>
    );
  }
  return (
    <>
      <FantasyPageHeader
        section="managers"
        eyebrow={managerEyebrow(data.manager.is_active, data.seasons)}
        title={fullName(id)}
        subtitle={managerSubtitle(data.manager)}
      />
      <FantasyPageMain>
        <SummaryFacts facts={data.facts} />
        {/* Keyed so an open card or loaded list doesn't carry over to the next manager. */}
        <div
          key={id}
          className="flex flex-col gap-[30px] [@media(min-width:1050px)]:grid [@media(min-width:1050px)]:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)] [@media(min-width:1050px)]:items-start [@media(min-width:1050px)]:gap-11 wider:!grid-cols-[minmax(0,1.2fr)_minmax(0,2fr)]"
        >
          <Seasons data={data} />
          <div className="flex min-w-0 flex-col gap-[30px] wider:grid wider:grid-cols-2 wider:items-start wider:gap-11">
            <HeadToHead data={data} />
            <TopPlayers data={data} />
          </div>
        </div>
        <Trades key={`trades-${id}`} data={data} />
      </FantasyPageMain>
    </>
  );
}

export function ErrorBoundary() {
  const error = useRouteError();
  const isMissing = isRouteErrorResponse(error) && error.status === 404;
  return (
    <>
      <FantasyPageHeader section="managers" eyebrow="Manager" title={isMissing ? "No such manager" : "Manager"} />
      <FantasyPageMain>
        <ErrorState
          title={isMissing ? "Manager not found" : undefined}
          message={isMissing ? "Nobody in the league has that number." : "This manager could not be loaded."}
        />
        <TextLink to={fantasyPaths.managers()}>See every manager</TextLink>
      </FantasyPageMain>
    </>
  );
}
