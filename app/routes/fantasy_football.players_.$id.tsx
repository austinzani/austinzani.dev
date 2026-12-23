import type { LoaderFunctionArgs, MetaFunction } from "@remix-run/node";
import type { ShouldRevalidateFunction } from "@remix-run/react";
import {
  isRouteErrorResponse,
  useLoaderData,
  useNavigationType,
  useRouteError,
  useSearchParams,
} from "@remix-run/react";
import { useEffect, useRef } from "react";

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
  ManagerCircles,
  NflLogo,
  Note,
  PlayerPhoto,
  PossibleStartsNote,
  SummaryFacts,
  TextLink,
  useFantasyLeague,
  useOpenCard,
} from "~/components/FantasyParts";
import { getPreview } from "~/og/index.server";
import { previewMeta } from "~/og/meta";
import type { FantasyShellHandle } from "~/routes/fantasy_football";
import { formatPoints } from "~/utils/fantasy/labels";
import { count } from "~/utils/fantasy/league-home";
import { nflTeamToShow } from "~/utils/fantasy/nfl-teams";
import { fantasyPaths } from "~/utils/fantasy/paths";
import {
  acquiredText,
  careerSeasons,
  managerTotals,
  ownersText,
  playerFacts,
  positionName,
  startedByText,
  stintText,
  type CareerRow,
  type CareerSeason,
} from "~/utils/fantasy/player-page";
import { possibleStarts } from "~/utils/fantasy/possible-starts.server";
import supabase from "~/utils/supabase";

export const handle: FantasyShellHandle = { pageHeader: true };

const BEST_GAMES = 5;

export const loader = async ({ params, request }: LoaderFunctionArgs) => {
  const idText = params.id ?? "";
  if (!/^\d{1,9}$/.test(idText)) throw new Response("No such player", { status: 404 });
  const id = Number(idText);

  const [preview, player, career, games, picks, unfinished, possible] = await Promise.all([
    getPreview(request, "league"),
    supabase.from("player").select("id, name, position, headshot_path").eq("id", id).maybeSingle(),
    supabase.rpc("player_career", { player: id }),
    supabase
      .from("lineup_entry")
      .select("points, week, team!inner(year, manager, logo_path)")
      .eq("player_id", id)
      .eq("is_starter", true)
      .not("points", "is", null)
      .order("points", { ascending: false })
      .order("id", { ascending: false })
      .limit(BEST_GAMES),
    supabase.from("draft_pick").select("year, round, team!inner(manager)").eq("player_id", id),
    supabase.from("season").select("year").neq("status", "complete"),
    possibleStarts(id),
  ]);
  const error = [player, career, games, picks, unfinished, possible].find((result) => result.error)?.error;
  if (error) console.error(`Player ${id} could not be loaded:`, error.message);
  if (error) return { preview, data: null };
  if (!player.data) throw new Response("No such player", { status: 404 });

  const rows = (career.data ?? []) as CareerRow[];
  return {
    preview,
    data: {
      player: {
        id,
        name: player.data.name,
        position: player.data.position,
        headshotPath: player.data.headshot_path,
        nflTeam: nflTeamToShow(rows),
      },
      seasons: careerSeasons(rows),
      bestGames: (games.data ?? []).flatMap(({ points, week, team }) =>
        team && points !== null
          ? [{ points, week, year: team.year, managerId: team.manager, logoPath: team.logo_path }]
          : []
      ),
      picks: (picks.data ?? []).flatMap(({ year, round, team }) =>
        team ? [{ year, round, managerId: team.manager }] : []
      ),
      unfinishedYears: (unfinished.data ?? []).map(({ year }) => year),
      possibleStarts: possible.data ?? [],
    },
  };
};

export const meta: MetaFunction<typeof loader> = (args) => {
  const name = args.data?.data?.player.name;
  if (!args.data) return [{ title: "Player not found" }];
  return previewMeta(name ? `${name} | Fantasy Football` : "Player | Fantasy Football")(args);
};

export const shouldRevalidate: ShouldRevalidateFunction = ({ currentUrl, nextUrl, defaultShouldRevalidate }) =>
  currentUrl.pathname === nextUrl.pathname && currentUrl.search !== nextUrl.search ? false : defaultShouldRevalidate;

type PlayerData = NonNullable<ReturnType<typeof useLoaderData<typeof loader>>["data"]>;

const segmentColors = ["bg-ink", "bg-accent", "bg-zinc-500", "bg-[#d4a373]", "bg-[#2f80ed]", "bg-[#1aa36f]", "bg-[#7c5cff]"];
const segmentColor = (index: number) => segmentColors[index % segmentColors.length];

/** Each manager's points, then gray for points nobody started, against the player's best season. */
function PointsBar({ season, most }: { season: CareerSeason; most: number }) {
  const width = (points: number) => `${(Math.max(points, 0) / most) * 100}%`;
  return (
    <span aria-hidden="true" className="mt-1.5 flex h-1.5 w-full overflow-hidden bg-zinc-100 dark:bg-zinc-800">
      {season.stints.map((stint, index) => (
        <span key={stint.managerId} className={segmentColor(index)} style={{ width: width(stint.points) }} />
      ))}
      <span className="bg-zinc-300 dark:bg-zinc-600" style={{ width: width(season.points - season.startPoints) }} />
    </span>
  );
}

function SeasonDetails({ season, data }: { season: CareerSeason; data: PlayerData }) {
  const { fullName, shortName } = useFantasyLeague();
  const { player } = data;
  const isShared = season.stints.length > 1;
  // A pick with no row of its own: dropped before Week 1, or never known to start.
  const otherPicks = data.picks.filter(
    (pick) => pick.year === season.year && !season.stints.some((stint) => stint.managerId === pick.managerId)
  );
  const isUnfinished = data.unfinishedYears.includes(season.year);
  return (
    <>
      {season.stints.length ? (
        <div className="-mt-2">
          {season.stints.map((stint, index) => {
            const acquired = acquiredText(stint, shortName);
            return (
              <ListRow
                key={stint.managerId}
                to={fantasyPaths.manager(stint.managerId)}
                media={
                  <ManagerCircle
                    manager={{ id: stint.managerId, name: fullName(stint.managerId), logoPath: stint.logoPath }}
                    scope="season"
                  />
                }
                title={
                  <>
                    {isShared ? (
                      <span aria-hidden="true" className={`mr-[7px] inline-block h-[11px] w-[11px] ${segmentColor(index)}`} />
                    ) : null}
                    {fullName(stint.managerId)}
                  </>
                }
                subtitle={
                  <>
                    <span className="block">{stintText(stint, season.rostersKnown)}</span>
                    {acquired ? <span className="block">{acquired}</span> : null}
                  </>
                }
                value={formatPoints(stint.points)}
              />
            );
          })}
        </div>
      ) : null}
      {otherPicks.map((pick) => (
        <p key={pick.managerId} className="text-sm">
          Drafted by {shortName(pick.managerId)} in round {pick.round}
          {season.rostersKnown ? "" : ", with no known starts for that team"}.
        </p>
      ))}
      {season.hasPlayed ? null : (
        <p className="text-sm">No NFL games in the weeks of the league's {season.year} season.</p>
      )}
      <KeyValueList
        items={[
          ...season.leftovers.map(({ label, points }) => ({ label, value: formatPoints(points) })),
          {
            label: <strong className="font-semibold">{isUnfinished ? "Season total so far" : "Season total"}</strong>,
            value: formatPoints(season.points),
          },
        ]}
      />
      <PossibleStartsNote
        starts={data.possibleStarts.filter((start) => start.year === season.year)}
        position={player.position}
      />
    </>
  );
}

function Seasons({ data }: { data: PlayerData }) {
  const { fullName, shortName } = useFantasyLeague();
  const { seasons, player } = data;
  const [params] = useSearchParams();
  const navigationType = useNavigationType();
  const listRef = useRef<HTMLDivElement>(null);
  const linked = seasons.find((season) => `${season.year}` === params.get("season"))?.year;
  const openCard = useOpenCard(linked ?? seasons[0]?.year);
  const loosePicks = data.picks.filter((pick) => !seasons.some((season) => season.year === pick.year));
  const most = Math.max(1, ...seasons.map((season) => season.points));

  // Not when coming back to the page, which returns to where it was.
  useEffect(() => {
    if (linked === undefined || linked === seasons[0]?.year) return;
    if (navigationType === "POP" && window.history.state?.idx) return;
    listRef.current?.querySelector(`[data-year="${linked}"]`)?.scrollIntoView({ block: "center" });
    // Only on arrival.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <FantasySection title="Season by season">
      {seasons.length || loosePicks.length ? null : <Note>There is nothing saved for this player in any season.</Note>}
      {loosePicks.map((pick) => (
        <Note key={pick.year}>
          Drafted by {shortName(pick.managerId)} in round {pick.round} in {pick.year}, with no NFL games in the
          weeks of that league season.
        </Note>
      ))}
      <div ref={listRef} className="flex flex-col gap-2">
        {seasons.map((season) => {
          const { stints } = season;
          const owners = ownersText(season, shortName);
          return (
            <div key={season.year} data-year={season.year}>
              <ExpandableCard
                {...openCard(season.year)}
                lead={season.year}
                media={
                  <ManagerCircles
                    scope="season"
                    managers={stints.map(({ managerId, logoPath }) => ({
                      id: managerId,
                      name: fullName(managerId),
                      logoPath,
                    }))}
                  />
                }
                title={owners.title ?? fullName(stints[0].managerId)}
                subtitle={owners.detail}
                below={<PointsBar season={season} most={most} />}
                value={
                  <span className="flex min-w-[49px] flex-col items-end gap-0.5">
                    {season.finish === null ? null : <FinishBadge position={player.position} finish={season.finish} />}
                    <span className="text-base leading-[1.4]">{formatPoints(season.points)}</span>
                  </span>
                }
              >
                <SeasonDetails season={season} data={data} />
              </ExpandableCard>
            </div>
          );
        })}
      </div>
      {seasons.length ? (
        <p className="text-[13px] leading-[1.4] text-ink-muted">
          The big number is every point the player scored that season. Each manager gets only the points from their own
          starts. Gray on a bar is the points nobody started.
          {seasons.some((season) => !season.rostersKnown) ? " Before 2018 only starters were saved, not benches or moves." : ""}
        </p>
      ) : null}
    </FantasySection>
  );
}

function BestGames({ data }: { data: PlayerData }) {
  const { fullName } = useFantasyLeague();
  return (
    <FantasySection title="Best games">
      {data.bestGames.length ? (
        <div>
          {data.bestGames.map(({ year, week, managerId, logoPath, points }, index) => (
            <ListRow
              key={`${year}-${week}`}
              to={fantasyPaths.matchup(year, week, managerId)}
              rank={index + 1}
              media={<ManagerCircle manager={{ id: managerId, name: fullName(managerId), logoPath }} scope="season" />}
              title={fullName(managerId)}
              subtitle={`${year} Week ${week}`}
              value={formatPoints(points)}
            />
          ))}
        </div>
      ) : (
        <Note>Nobody is known to have started this player.</Note>
      )}
    </FantasySection>
  );
}

function ByManager({ data }: { data: PlayerData }) {
  const { fullName } = useFantasyLeague();
  const totals = managerTotals(data.seasons);
  if (!totals.length) return null;
  return (
    <FantasySection title="By manager" note="Points while in that manager's lineup.">
      <div>
        {totals.map(({ id, seasons, starts, points }) => (
          <ListRow
            key={id}
            to={fantasyPaths.manager(id)}
            media={<ManagerCircle manager={{ id, name: fullName(id) }} scope="all-time" />}
            title={fullName(id)}
            subtitle={`${count(seasons, "season")}, ${count(starts, "start")}`}
            value={formatPoints(points)}
          />
        ))}
      </div>
    </FantasySection>
  );
}

const back = { to: fantasyPaths.players(), label: "Players" };

export default function Player() {
  const { data } = useLoaderData<typeof loader>();
  const { hasError, shortName } = useFantasyLeague();
  if (!data || hasError) {
    return (
      <>
        <FantasyPageHeader section="players" title={data?.player.name ?? "Player"} back={back} />
        <FantasyPageMain>
          <ErrorState message="This player's history could not be loaded." />
        </FantasyPageMain>
      </>
    );
  }

  const { player, seasons, bestGames, possibleStarts } = data;
  const possibleWeeks = new Set(possibleStarts.map(({ year, week }) => `${year}-${week}`)).size;
  const isDefense = player.position === "DST";
  return (
    <>
      <FantasyPageHeader
        section="players"
        back={back}
        eyebrow={`Player · ${positionName(player.position)}`}
        title={player.name}
        titleStart={<PlayerPhoto player={player} size="hero" />}
        titleEnd={isDefense ? undefined : <NflLogo team={player.nflTeam} onBlack size="hero" />}
        subtitle={startedByText(managerTotals(seasons).length, player.position)}
      />
      <FantasyPageMain>
        <SummaryFacts facts={playerFacts(seasons, player.position, bestGames[0] ?? null, shortName)} />
        {possibleStarts.length ? (
          <Note>
            These totals may be missing up to {count(possibleWeeks, "start")}. The records don't name every starter
            before 2017, and {isDefense ? "they" : "he"} may have been one of them. The seasons it could change say so.
          </Note>
        ) : null}
        {/* Keyed so an open card doesn't carry over to the next player. */}
        <div
          key={player.id}
          className="flex flex-col gap-[30px] wide:grid wide:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] wide:items-start wide:gap-11 wider:grid-cols-[minmax(0,1.5fr)_minmax(0,2fr)]"
        >
          <Seasons data={data} />
          <div className="flex min-w-0 flex-col gap-[30px] wider:grid wider:grid-cols-2 wider:items-start wider:gap-11">
            <BestGames data={data} />
            <ByManager data={data} />
          </div>
        </div>
      </FantasyPageMain>
    </>
  );
}

export function ErrorBoundary() {
  const error = useRouteError();
  const isMissing = isRouteErrorResponse(error) && error.status === 404;
  return (
    <>
      <FantasyPageHeader section="players" back={back} title={isMissing ? "No such player" : "Player"} />
      <FantasyPageMain>
        <ErrorState
          title={isMissing ? "Player not found" : undefined}
          message={isMissing ? "No player has that number." : "This player could not be loaded."}
        />
        <TextLink to={fantasyPaths.players()}>Search every player</TextLink>
      </FantasyPageMain>
    </>
  );
}
