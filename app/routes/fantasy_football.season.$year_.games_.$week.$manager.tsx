import type { LoaderFunctionArgs, MetaFunction } from "@remix-run/node";
import type { ShouldRevalidateFunction } from "@remix-run/react";
import { Link, isRouteErrorResponse, useLoaderData, useParams, useRouteError } from "@remix-run/react";

import ErrorState from "~/components/ErrorState";
import {
  FantasyPageHeader,
  FantasyPageMain,
  FantasySection,
  HeaderFaceOff,
  Note,
  PlayerName,
  PlayerPhoto,
  PlayerRow,
  SeasonLine,
  TextLink,
  focusClass,
  useFantasyLeague,
} from "~/components/FantasyParts";
import { getPreview } from "~/og/index.server";
import { previewMeta } from "~/og/meta";
import { gameSlug } from "~/og/names";
import type { FantasyShellHandle } from "~/routes/fantasy_football";
import {
  lineupNotes,
  optionPlayerIds,
  pairLineups,
  readLineup,
  type BoxPlayer,
  type Lineup,
  type Starter,
} from "~/utils/fantasy/box-score";
import { findGame, gameColumns, gameTitle, readGames, type GameSide } from "~/utils/fantasy/games";
import { finishLabel, formatTeamPoints, listText } from "~/utils/fantasy/labels";
import { fantasyPaths } from "~/utils/fantasy/paths";
import supabase from "~/utils/supabase";

export const handle: FantasyShellHandle = { pageHeader: true };

const noGame = () => new Response("No such game", { status: 404 });

export const loader = async ({ params, request }: LoaderFunctionArgs) => {
  const [year, week, managerId] = [params.year, params.week, params.manager].map((text) =>
    /^\d{1,4}$/.test(text ?? "") ? Number(text) : 0
  );
  if (!year || !week || !managerId) throw noGame();

  const [season, rows, box] = await Promise.all([
    supabase
      .from("season")
      .select("year, regular_season_weeks, total_weeks, roster_slots")
      .eq("year", year)
      .maybeSingle(),
    supabase.from("game_detail").select(gameColumns).eq("year", year),
    supabase.rpc("matchup_box_score", { season_year: year, selected_week: week, manager_id: managerId }),
  ]);
  if (!season.error && !season.data) throw noGame();

  const game =
    season.data && rows.data
      ? findGame(
          readGames(rows.data, {
            ...season.data,
            total_weeks: season.data.total_weeks ?? season.data.regular_season_weeks + 3,
          }),
          week,
          managerId
        )
      : undefined;
  if (!season.error && !rows.error && !game) throw noGame();

  const optionIds = optionPlayerIds(box.data ?? []);
  const [positions, preview] = await Promise.all([
    supabase.from("player").select("id, position").in("id", optionIds),
    game?.away
      ? getPreview(request, "matchup", { year, week, game: gameSlug(game.home.managerName) })
      : getPreview(request, "week", { year, week }),
  ]);

  const error = [season, rows, box, positions].find((result) => result.error)?.error;
  if (error) console.error(`Game ${year} week ${week} of ${managerId} could not be loaded:`, error.message);
  if (error || !season.data || !game) return { preview, year, week, data: null };

  const slots = season.data.roster_slots ?? [];
  const positionById = new Map((positions.data ?? []).map((player) => [player.id, player.position]));
  const lineupOf = (side: GameSide) => readLineup(box.data ?? [], side.managerId, slots, positionById);
  return {
    preview,
    year,
    week,
    data: {
      game,
      home: lineupOf(game.home),
      away: game.away ? lineupOf(game.away) : null,
      hasSlots: (box.data ?? []).some((row) => row.slot),
    },
  };
};

const gameMeta = previewMeta();
export const meta: MetaFunction<typeof loader> = (args) =>
  args.data ? gameMeta(args) : [{ title: "Game not found" }];

// Only the player pop-up changes the query string here.
export const shouldRevalidate: ShouldRevalidateFunction = ({ currentUrl, nextUrl, defaultShouldRevalidate }) =>
  currentUrl.pathname === nextUrl.pathname && currentUrl.search !== nextUrl.search ? false : defaultShouldRevalidate;

type MatchupData = NonNullable<ReturnType<typeof useLoaderData<typeof loader>>["data"]>;

const slotLabel = (slot: string) => finishLabel(slot, null);

const certaintyLabels = { inferred: "Inferred starter", less_certain: "Inferred starter, less certain" };

type SideProps = { starter: Starter | null; year: number; isRight?: boolean; isWinner?: boolean };

/** One side of a lineup row. */
function StarterSide({ starter, year, isRight, isWinner }: SideProps) {
  const className = `flex min-w-0 flex-1 flex-col gap-1.5 px-2 py-2.5 wide:items-center wide:gap-3.5 wide:px-3.5 wide:py-3 ${
    isRight ? "items-end text-right wide:flex-row-reverse" : "wide:flex-row"
  }`;
  const textClass = "flex min-w-0 max-w-full flex-col gap-0.5 [overflow-wrap:anywhere]";
  const smallClass = "text-[13px] leading-[1.4]";

  if (!starter) {
    return (
      <div className={`${className} justify-center text-ink-muted`}>
        <span className={smallClass}>Empty spot</span>
      </div>
    );
  }
  if (starter.kind === "unknown") {
    const { possibleNames } = starter;
    return (
      <div className={className}>
        <PlayerPhoto player={{ position: "", headshotPath: null }} size="lineup" />
        <span className={textClass}>
          <span className="font-mono text-lg font-semibold leading-[1.4]">-</span>
          <span className="font-semibold leading-tight">Unknown starter</span>
          <span className={`${smallClass} text-ink-muted`}>
            {possibleNames.length ? `Possibly ${listText(possibleNames, "or")}` : "No record of who it was"}
          </span>
        </span>
      </div>
    );
  }

  const { player, isSpotGuess } = starter;
  return (
    <Link
      to={fantasyPaths.player(player.id, year)}
      className={`${className} no-underline hover:underline ${
        isWinner ? "bg-accent-soft text-accent-ink" : "text-ink"
      } ${focusClass}`}
    >
      <PlayerPhoto player={player} size="lineup" />
      <span className={textClass}>
        <span className="font-mono text-lg font-semibold leading-[1.4]">{formatTeamPoints(player.points, year)}</span>
        <span className="font-semibold leading-tight">
          <PlayerName player={player} />
        </span>
        <span className={`${smallClass} ${isWinner ? "" : "text-ink-muted"}`}>
          <SeasonLine position={player.position} finish={player.finish} points={player.seasonPoints} year={year} />
        </span>
        {player.statLine ? (
          <span className={`${smallClass} ${isWinner ? "" : "text-ink-muted"}`}>{player.statLine}</span>
        ) : null}
        {player.certainty === "confirmed" ? null : (
          <span className={`${smallClass} font-semibold ${isWinner ? "" : "text-accent-text"}`}>
            {certaintyLabels[player.certainty]}
          </span>
        )}
        {isSpotGuess ? (
          <span className={`${smallClass} font-semibold ${isWinner ? "" : "text-accent-text"}`}>Spot not certain</span>
        ) : null}
      </span>
    </Link>
  );
}

const rowClass = "flex border-b border-dashed border-zinc-400 dark:border-line-muted";

const SlotName = ({ slot }: { slot: string }) => (
  <span className="flex w-11 shrink-0 items-center justify-center text-center font-mono text-xs font-semibold text-ink-muted wide:w-[70px] wide:text-[13px]">
    {slotLabel(slot)}
  </span>
);

function PlayerScores({ data: { game, home, away, hasSlots } }: { data: MatchupData }) {
  const { shortName } = useFantasyLeague();
  const sides = [{ side: game.home, lineup: home }, ...(game.away && away ? [{ side: game.away, lineup: away }] : [])];
  const missing = sides.filter(({ lineup }) => !lineup.spots.length);
  const unrecorded = sides
    .filter(({ lineup }) => lineup.spots.length && lineup.spots.every(({ starter }) => starter?.kind === "unknown"))
    .map(({ side }) => shortName(side.managerId));
  const hasStarters = missing.length < sides.length;
  const notes = lineupNotes(
    sides.map(({ side, lineup }) => ({ name: shortName(side.managerId), lineup })),
    hasSlots
  );

  return (
    <FantasySection title="Player scores" note={notes.length ? notes.join(" ") : undefined}>
      {unrecorded.length ? (
        <Note>ESPN has no record of {listText(unrecorded)}'s starters this week, so all of them are unknown.</Note>
      ) : null}
      {missing.map(({ side, lineup }) => (
        <Note key={side.managerId}>
          {lineup.bench.length
            ? `${shortName(side.managerId)} didn't start anyone this week.`
            : `There is no lineup for ${shortName(side.managerId)} this week.`}
        </Note>
      ))}
      {hasStarters ? (
        <div className="border-t-[1.5px] border-line">
          {away
            ? pairLineups(home, away).map((row, index) => (
                <div key={index} className={rowClass}>
                  <StarterSide starter={row.home} year={game.year} isWinner={row.winner === "home"} />
                  <SlotName slot={row.slot} />
                  <StarterSide starter={row.away} year={game.year} isWinner={row.winner === "away"} isRight />
                </div>
              ))
            : home.spots.map(({ slot, starter }, index) => (
                <div key={index} className={rowClass}>
                  <SlotName slot={slot} />
                  <StarterSide starter={starter} year={game.year} />
                </div>
              ))}
        </div>
      ) : null}
    </FantasySection>
  );
}

function Bench({ side, players, year, className }: { side: GameSide; players: BoxPlayer[]; year: number; className: string }) {
  const { shortName } = useFantasyLeague();
  return (
    <section className={`flex min-w-0 flex-col gap-3.5 ${className}`}>
      <h2 className="font-display text-2xl leading-[1.05]">{shortName(side.managerId)}'s bench</h2>
      <div>
        {players.map((player) => (
          <PlayerRow
            key={player.id}
            to={fantasyPaths.player(player.id, year)}
            player={player}
            detail={
              <SeasonLine position={player.position} finish={player.finish} points={player.seasonPoints} year={year} />
            }
            points={player.points}
          />
        ))}
      </div>
    </section>
  );
}

function Matchup({ data }: { data: MatchupData }) {
  const { game, home, away } = data;
  const { shortName } = useFantasyLeague();
  const winner = game.home.isWinner ? game.home : game.away;
  const benchOf = (side: GameSide | null, lineup: Lineup | null, className: string) =>
    side && lineup?.bench.length ? (
      <Bench side={side} players={lineup.bench} year={game.year} className={className} />
    ) : null;
  return (
    <div className="flex flex-col gap-[30px] wide:grid wide:grid-cols-2 wide:gap-x-10 wide:gap-y-8 wider:grid-cols-[320px_minmax(0,1fr)_320px] wider:items-start wider:gap-11">
      <div className="flex min-w-0 flex-col gap-[30px] wide:col-span-2 wider:col-span-1 wider:col-start-2 wider:row-start-1">
        {game.wonOnBench && winner ? (
          <Note>
            The game ended level at {formatTeamPoints(winner.score ?? 0, game.year)}. ESPN gave it to{" "}
            {shortName(winner.managerId)} on bench points.
          </Note>
        ) : null}
        <PlayerScores data={data} />
      </div>
      {benchOf(game.home, home, "wider:col-start-1 wider:row-start-1")}
      {benchOf(game.away, away, "wider:col-start-3 wider:row-start-1")}
    </div>
  );
}

export default function MatchupPage() {
  const { year, week, data } = useLoaderData<typeof loader>();
  const { hasError } = useFantasyLeague();

  if (!data || hasError) {
    return (
      <>
        <FantasyPageHeader
          section="seasons"
          eyebrow={year}
          title={`Week ${week}`}
          back={{ to: fantasyPaths.games(year, { week }), label: `Week ${week} games` }}
        />
        <FantasyPageMain>
          <ErrorState message="This game could not be loaded." />
        </FantasyPageMain>
      </>
    );
  }

  const { game } = data;
  const isRegular = game.stage === "regular";
  const faceOff = (side: GameSide) => ({
    manager: { id: side.managerId, name: side.managerName, logoPath: side.logoPath },
    detail: side.teamName,
    score: side.score === null ? (game.away ? "-" : "Bye") : formatTeamPoints(side.score, year),
    isWinner: side.isWinner,
  });
  return (
    <>
      <FantasyPageHeader
        section="seasons"
        eyebrow={isRegular ? `${year} season` : `${year} · Week ${week}`}
        title={gameTitle(game)}
        back={
          isRegular
            ? { to: fantasyPaths.games(year, { week }), label: `Week ${week} games` }
            : { to: fantasyPaths.games(year, { view: "playoffs" }), label: "Playoffs" }
        }
      >
        <HeaderFaceOff
          scope="season"
          scoreType="points"
          sides={game.away ? [faceOff(game.home), faceOff(game.away)] : [faceOff(game.home)]}
        />
      </FantasyPageHeader>
      <FantasyPageMain>
        <Matchup data={data} />
      </FantasyPageMain>
    </>
  );
}

export function ErrorBoundary() {
  const error = useRouteError();
  const params = useParams();
  const isMissing = isRouteErrorResponse(error) && error.status === 404;
  const year = /^\d{4}$/.test(params.year ?? "") ? Number(params.year) : null;
  return (
    <>
      <FantasyPageHeader section="seasons" title={isMissing ? "No such game" : "Game"} />
      <FantasyPageMain>
        <ErrorState
          title={isMissing ? "Game not found" : undefined}
          message={isMissing ? "There is no game for that manager and week." : "This game could not be loaded."}
        />
        {year ? <TextLink to={fantasyPaths.games(year)}>Open the {year} games</TextLink> : null}
      </FantasyPageMain>
    </>
  );
}
