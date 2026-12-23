import type { LoaderFunctionArgs, MetaFunction } from "@remix-run/node";
import type { ShouldRevalidateFunction } from "@remix-run/react";
import { Link, isRouteErrorResponse, useLoaderData, useRouteError } from "@remix-run/react";

import ErrorState from "~/components/ErrorState";
import {
  FantasyPageHeader,
  FantasyPageMain,
  FantasySection,
  ListRow,
  ManagerCircle,
  Note,
  PlayerName,
  PlayerPhoto,
  PlayerRow,
  SeasonLine,
  TextLink,
  cardClass,
  focusClass,
  labelClass,
  useFantasyLeague,
} from "~/components/FantasyParts";
import { getPreview } from "~/og/index.server";
import { previewMeta } from "~/og/meta";
import type { FantasyShellHandle } from "~/routes/fantasy_football";
import { count } from "~/utils/fantasy/league-home";
import {
  bidsNote,
  commissionerMovesFrom,
  moveCounts,
  pickupsNote,
  readBids,
  readTrades,
  startsText,
  tradesNote,
  type BidRow,
  type Trade,
  type TradeRow,
  type TradeSide,
} from "~/utils/fantasy/moves";
import { fantasyPaths } from "~/utils/fantasy/paths";
import { weekRanges } from "~/utils/fantasy/week-ranges";
import supabase from "~/utils/supabase";

export const handle: FantasyShellHandle = { pageHeader: true };

const BIDS_SHOWN = 12;

/** Stops a line breaking inside "11-12" or "Week 5". */
const keepWeeksWhole = (text: string) =>
  text.replace(/(\d)-(?=\d)/g, "$1\u2060-\u2060").replace(/(Weeks?) (?=\d)/g, "$1\u00a0");

export const loader = async ({ params, request }: LoaderFunctionArgs) => {
  const yearText = params.year ?? "";
  if (!/^\d{4}$/.test(yearText)) throw new Response("No such season", { status: 404 });
  const year = Number(yearText);

  const countMoves = (status: string, type: string) =>
    supabase
      .from("transaction")
      .select("id", { count: "exact", head: true })
      .eq("year", year)
      .eq("status", status)
      .eq("type", type);

  const [season, teams, seasonMoves, trades, bids, waivers, freeAgents, failed, commissioner, preview] =
    await Promise.all([
      supabase
        .from("season")
        .select("status, regular_season_weeks, total_weeks, current_week, waiver_budget")
        .eq("year", year)
        .maybeSingle(),
      supabase.from("team_season").select("manager_id, logo_path, pickups, trades").eq("year", year),
      supabase.from("season_moves").select("year, trades, moves_known").order("year"),
      supabase.rpc("trade_history", { season_year: year }),
      supabase.rpc("season_waiver_bids", { season_year: year }),
      countMoves("complete", "waiver"),
      countMoves("complete", "free_agent"),
      countMoves("failed", "waiver"),
      countMoves("complete", "commissioner").gte("occurred_at", commissionerMovesFrom(year)),
      getPreview(request, "season", { year }),
    ]);
  if (!season.error && !season.data) throw new Response("No such season", { status: 404 });

  const error = [season, teams, seasonMoves, trades, bids, waivers, freeAgents, failed, commissioner].find(
    (result) => result.error
  )?.error;
  if (error) console.error(`The ${year} moves could not be loaded:`, error.message);
  if (error || !season.data) return { preview, year, data: null };

  const { status, regular_season_weeks, total_weeks, current_week, waiver_budget } = season.data;
  const totalWeeks = total_weeks ?? regular_season_weeks + 3;
  const tradesByYear = (seasonMoves.data ?? []).flatMap((row) =>
    row.year === null ? [] : [{ year: row.year, trades: row.trades ?? 0 }]
  );
  const teamRows = (teams.data ?? []).flatMap((team) =>
    team.manager_id === null
      ? []
      : [{ managerId: team.manager_id, logoPath: team.logo_path, pickups: team.pickups ?? 0, trades: team.trades ?? 0 }]
  );
  const pickups = teamRows.reduce((sum, team) => sum + team.pickups, 0);
  const movesKnown = seasonMoves.data?.find((row) => row.year === year)?.moves_known ?? year >= 2018;
  // The generated types miss which columns can be null.
  const bidRows = (bids.data ?? []) as BidRow[];

  return {
    preview,
    year,
    data: {
      isOver: status === "complete",
      lastWeek: status === "upcoming" ? 0 : Math.min(current_week ?? totalWeeks, totalWeeks),
      totalWeeks,
      budget: waiver_budget,
      movesKnown,
      teams: teamRows.sort((a, b) => b.pickups - a.pickups),
      pickups,
      tradeCount: tradesByYear.find((row) => row.year === year)?.trades ?? 0,
      tradesByYear,
      tradeRows: (trades.data ?? []) as TradeRow[],
      bids: readBids(bidRows.slice(0, BIDS_SHOWN), { year, totalWeeks }),
      counts: movesKnown
        ? moveCounts({
            waivers: waivers.count ?? 0,
            freeAgents: freeAgents.count ?? 0,
            commissioner: commissioner.count ?? 0,
            failed: failed.count ?? 0,
            pickups,
            paidClaims: bidRows.length,
          })
        : null,
    },
  };
};

export const meta: MetaFunction<typeof loader> = (args) =>
  args.data ? previewMeta(`${args.data.year} trades and waivers`)(args) : [{ title: "Moves not found" }];

// Only the player pop-up changes the query string.
export const shouldRevalidate: ShouldRevalidateFunction = ({ currentUrl, nextUrl, defaultShouldRevalidate }) =>
  currentUrl.pathname === nextUrl.pathname && currentUrl.search !== nextUrl.search ? false : defaultShouldRevalidate;

type MovesData = NonNullable<ReturnType<typeof useLoaderData<typeof loader>>["data"]>;

type SideProps = { side: TradeSide; year: number; logoPath: string | null; showsSender: boolean };

function Side({ side: { managerId, got, dropped }, year, logoPath, showsSender }: SideProps) {
  const { shortName } = useFantasyLeague();
  const name = shortName(managerId);
  const sender = (fromId: number | null) =>
    showsSender && fromId !== null ? <span>From {shortName(fromId)}</span> : null;
  return (
    <div className="flex min-w-0 flex-1 flex-col gap-2.5 [overflow-wrap:anywhere]">
      <h3 className="flex items-center gap-2 font-semibold">
        <ManagerCircle manager={{ id: managerId, name, logoPath }} scope="season" />
        <span className="min-w-0">{name} got</span>
      </h3>
      {got.map((item) =>
        item.kind === "money" ? (
          <p key={`money-${item.fromId}`} className="flex flex-col text-[13px] leading-[1.4] text-ink-muted">
            <span className="text-[15px] font-semibold text-ink">${item.amount} waiver money</span>
            {sender(item.fromId)}
          </p>
        ) : (
          <Link
            key={item.player.id}
            to={fantasyPaths.player(item.player.id, year)}
            className={`group flex min-w-0 flex-col gap-1.5 text-ink no-underline wide:flex-row ${focusClass}`}
          >
            <PlayerPhoto player={item.player} />
            <span className="flex min-w-0 flex-col text-[13px] leading-[1.4] text-ink-muted">
              <span className="text-[15px] font-semibold leading-[1.3] text-ink group-hover:text-accent-text">
                <PlayerName player={item.player} />
              </span>
              <span>
                <SeasonLine position={item.player.position} finish={item.finish} points={item.points} />
              </span>
              <span>{keepWeeksWhole(startsText(item.startsAfter, name))}</span>
              {sender(item.fromId)}
            </span>
          </Link>
        )
      )}
      {got.length ? null : <p className="text-[13px] text-ink-muted">Nothing</p>}
      {dropped.map((player) => (
        <p key={player} className="text-[13px] leading-[1.4] text-ink-muted">
          Dropped {player} in the same move
        </p>
      ))}
    </div>
  );
}

function TradeCard({ trade, year, logos }: { trade: Trade; year: number; logos: Map<number, string | null> }) {
  const hasMoreTeams = trade.sides.length > 2;
  return (
    <article className={`${cardClass} flex flex-col gap-3 p-3.5`}>
      <span className={labelClass}>{trade.when}</span>
      <div
        className={`flex ${
          hasMoreTeams
            ? "flex-col gap-3.5 [&>*+*]:border-t [&>*+*]:pt-3.5"
            : "gap-3.5 [&>*+*]:border-l [&>*+*]:pl-3.5"
        } [&>*+*]:border-zinc-400 dark:[&>*+*]:border-line-muted`}
      >
        {trade.sides.map((side) => (
          <Side
            key={side.managerId}
            side={side}
            year={year}
            logoPath={logos.get(side.managerId) ?? null}
            showsSender={hasMoreTeams}
          />
        ))}
      </div>
    </article>
  );
}

function TradesByYear({ rows, year }: { rows: MovesData["tradesByYear"]; year: number }) {
  const most = Math.max(1, ...rows.map((row) => row.trades));
  return (
    <ol className="flex h-[150px] gap-1 wide:gap-1.5">
      {rows.map((row) => (
        <li
          key={row.year}
          aria-current={row.year === year ? "true" : undefined}
          className="flex min-w-0 flex-1 flex-col items-center justify-end gap-[5px] font-mono font-semibold"
        >
          <span className="sr-only">
            {row.year}: {count(row.trades, "trade")}
          </span>
          <span aria-hidden="true">{row.trades}</span>
          <span
            aria-hidden="true"
            className={`w-full ${row.year === year ? "bg-accent" : "bg-ink"}`}
            style={{ height: Math.round((row.trades / most) * 96) }}
          />
          <span aria-hidden="true" className="text-xs">
            <span className="hidden wide:inline">’</span>
            {`${row.year}`.slice(2)}
          </span>
        </li>
      ))}
    </ol>
  );
}

function Moves({ year, data }: { year: number; data: MovesData }) {
  const { fullName, shortName } = useFantasyLeague();
  const { isOver, lastWeek, totalWeeks, budget, movesKnown, teams, tradeCount, bids, counts } = data;
  const trades = readTrades(data.tradeRows, { year, totalWeeks }, shortName);
  const logos = new Map(teams.map((team) => [team.managerId, team.logoPath]));
  const waiverNote = bidsNote({ year, budget, isOver, movesKnown, freeClaims: counts?.freeClaims ?? 0 });

  return (
    <div className="flex flex-col gap-8 wide:grid wide:grid-cols-2 wide:items-start wide:gap-x-11 wide:gap-y-9 wider:grid-cols-[minmax(0,1.2fr)_minmax(0,1.2fr)_minmax(0,0.8fr)]">
      <div className="flex min-w-0 flex-col gap-7">
        <FantasySection title="Trades" note={trades.length ? tradesNote(isOver, lastWeek) : undefined}>
          {trades.length ? (
            <div className="flex flex-col gap-2">
              {trades.map((trade) => (
                <TradeCard key={trade.id} trade={trade} year={year} logos={logos} />
              ))}
            </div>
          ) : (
            <Note>
              {movesKnown
                ? `No trades ${isOver ? `in ${year}` : "yet"}.`
                : `Individual moves weren't saved before 2018, so there's no list of who was traded. The league made ${count(
                    tradeCount,
                    "trade"
                  )} in ${year}.`}
            </Note>
          )}
        </FantasySection>
        <FantasySection title="Trades by year">
          <TradesByYear rows={data.tradesByYear} year={year} />
        </FantasySection>
      </div>
      {bids.length ? (
        <FantasySection title="Biggest waiver bids" note={waiverNote}>
          <div>
            {bids.map((bid) => (
              <PlayerRow
                key={bid.id}
                player={bid.player}
                to={fantasyPaths.player(bid.player.id, year)}
                lead={`$${bid.amount}`}
                detail={
                  <>
                    <SeasonLine position={bid.player.position} finish={bid.finish} points={bid.points} />
                    <span className="block">
                      {keepWeeksWhole(`${fullName(bid.managerId)}, ${bid.when.toLowerCase().replace("week", "Week")}`)}
                    </span>
                    <span className="block">
                      {bid.startsAfter.weeks.length ? keepWeeksWhole(`Started ${weekRanges(bid.startsAfter.weeks)}`) : "No starts"}
                    </span>
                  </>
                }
                points={bid.startsAfter.points}
                pointsNote={`for ${shortName(bid.managerId)}`}
              />
            ))}
          </div>
        </FantasySection>
      ) : (
        <FantasySection title="Waiver bids">
          <Note>{movesKnown && budget !== null ? `No winning bids above $0 ${isOver ? `in ${year}` : "yet"}.` : waiverNote}</Note>
        </FantasySection>
      )}
      <div className="min-w-0 wide:col-span-2 wider:col-span-1">
        <FantasySection title="Pickups by team" note={pickupsNote(counts)}>
          <div className="wide:columns-2 wide:gap-x-11 wider:columns-1">
            {teams.map((team) => (
              <div key={team.managerId} className="break-inside-avoid">
                <ListRow
                  to={fantasyPaths.manager(team.managerId)}
                  media={
                    <ManagerCircle
                      manager={{ id: team.managerId, name: fullName(team.managerId), logoPath: team.logoPath }}
                      scope="season"
                    />
                  }
                  title={fullName(team.managerId)}
                  subtitle={movesKnown ? undefined : team.trades ? count(team.trades, "trade") : "No trades"}
                  value={team.pickups}
                />
              </div>
            ))}
          </div>
        </FantasySection>
      </div>
    </div>
  );
}

export default function MovesPage() {
  const { year, data } = useLoaderData<typeof loader>();
  const { hasError } = useFantasyLeague();
  return (
    <>
      <FantasyPageHeader
        section="seasons"
        title="Moves"
        subtitle={data ? `${count(data.tradeCount, "trade")} and ${count(data.pickups, "pickup")}` : undefined}
        back={{ to: fantasyPaths.season(year), label: `${year} season` }}
      />
      <FantasyPageMain>
        {!data || hasError ? (
          <ErrorState message="These moves could not be loaded." />
        ) : (
          <Moves year={year} data={data} />
        )}
      </FantasyPageMain>
    </>
  );
}

export function ErrorBoundary() {
  const error = useRouteError();
  const { latestSeason } = useFantasyLeague();
  const isMissing = isRouteErrorResponse(error) && error.status === 404;
  return (
    <>
      <FantasyPageHeader section="seasons" title="Moves" />
      <FantasyPageMain>
        <ErrorState
          title={isMissing ? "Season not found" : undefined}
          message={isMissing ? "The league has no season for that year." : "These moves could not be loaded."}
        />
        {latestSeason ? (
          <TextLink to={fantasyPaths.moves(latestSeason)}>Open the {latestSeason} moves</TextLink>
        ) : null}
      </FantasyPageMain>
    </>
  );
}
