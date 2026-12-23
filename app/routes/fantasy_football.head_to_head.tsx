import type { LoaderFunctionArgs, MetaFunction } from "@remix-run/node";
import { isRouteErrorResponse, useLoaderData, useRouteError } from "@remix-run/react";
import { useEffect, useId, useRef, useState } from "react";

import ErrorState from "~/components/ErrorState";
import {
  FantasyPageHeader,
  FantasyPageMain,
  FantasySection,
  HeaderFaceOff,
  Note,
  TextLink,
  focusClass,
  labelClass,
  useFantasyLeague,
} from "~/components/FantasyParts";
import { getPreview } from "~/og/index.server";
import { previewMeta } from "~/og/meta";
import type { FantasyShellHandle } from "~/routes/fantasy_football";
import { barWidth, comparePair, pairGames, pairRecord, resultText, type PairGame } from "~/utils/fantasy/head-to-head";
import { formatTeamPoints } from "~/utils/fantasy/labels";
import { count } from "~/utils/fantasy/league-home";
import { fantasyPaths } from "~/utils/fantasy/paths";
import supabase from "~/utils/supabase";

export const handle: FantasyShellHandle = { pageHeader: true };

const noManager = () => new Response("No such manager", { status: 404 });

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const search = new URL(request.url).searchParams;
  const ids = ["team_one", "team_two"].map((name) => search.get(name)).filter((text): text is string => Boolean(text));
  if (ids.some((text) => !/^\d{1,9}$/.test(text))) throw noManager();
  const [leftId, rightId] = ids.map(Number);

  const [preview, standings, rows, seasons] = await Promise.all([
    getPreview(request, "head-to-head", { team_one: leftId, team_two: rightId }),
    supabase.rpc("league_standings"),
    supabase.rpc("head_to_head_matchups", { team_one: leftId ?? 0, team_two: rightId ?? 0 }),
    supabase.from("season").select("year, regular_season_weeks, total_weeks"),
  ]);
  const error = [standings, rows, seasons].find((result) => result.error)?.error;
  if (error) {
    console.error(`Head to head ${leftId} and ${rightId} could not be loaded:`, error.message);
    return { preview, status: "error" as const };
  }

  const managers = [leftId, rightId].map((id) => standings.data?.find((row) => row.id === id));
  if (ids.some((_, index) => !managers[index])) throw noManager();
  const [left, right] = managers;
  if (!left || !right) return { preview, status: "not-chosen" as const };
  if (left.id === right.id) return { preview, status: "same-manager" as const, managerId: left.id };

  const games = pairGames(rows.data ?? [], seasons.data ?? [], left.id);
  return {
    preview,
    status: "ready" as const,
    left: { id: left.id, name: left.name },
    right: { id: right.id, name: right.name },
    games,
    stats: games.length ? comparePair(games, [left.title_years.length, right.title_years.length]) : [],
  };
};

const pairMeta = previewMeta();
export const meta: MetaFunction<typeof loader> = (args) =>
  args.data ? pairMeta(args) : [{ title: "Manager not found" }];

type PairData = Extract<ReturnType<typeof useLoaderData<typeof loader>>, { status: "ready" }>;

function StatComparison({ data: { left, right, games, stats } }: { data: PairData }) {
  const { shortName } = useFantasyLeague();
  const numberClass = "font-mono text-base font-semibold";
  return (
    <FantasySection title="Stat comparison">
      <table className="w-full border-t-[1.5px] border-line">
        <thead className="sr-only">
          <tr>
            <th scope="col">{shortName(left.id)}</th>
            <th scope="col">Stat</th>
            <th scope="col">{shortName(right.id)}</th>
          </tr>
        </thead>
        <tbody>
          {stats.map((stat) => (
            <tr key={stat.label} className="h-[46px] border-b border-dashed border-zinc-400 dark:border-line-muted">
              <td className={`w-[30%] p-0 text-left ${numberClass} ${stat.better === "left" ? "text-accent-text" : ""}`}>
                {stat.left}
              </td>
              <th scope="row" className="px-1 py-0 text-center text-[14.5px] font-normal">
                {stat.label}
              </th>
              <td className={`w-[30%] p-0 text-right ${numberClass} ${stat.better === "right" ? "text-accent-text" : ""}`}>
                {stat.right}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="text-[13px] leading-[1.4] text-ink-muted">
        Counts every game, including playoff, consolation and Toilet Bowl games. Each kind of game shows wins. The
        better number is in color.
        {games.some(({ wonOnBench }) => wonOnBench)
          ? " A level game settled on bench points counts as a win, but not in the winning margins."
          : null}
      </p>
    </FantasySection>
  );
}

type GameRowProps = {
  game: PairGame;
  data: PairData;
  isOpen: boolean;
  onToggle: () => void;
  /** How far down the third column the open game sits on a wide screen. */
  panelTop: number;
};

function GameRow({ game, data, isOpen, onToggle, panelTop }: GameRowProps) {
  const { shortName } = useFantasyLeague();
  const detailsId = useId();
  const { year, week, kind, winner } = game;
  const names = { left: shortName(data.left.id), right: shortName(data.right.id) };
  const result = resultText(game, names.left, names.right);
  const width = `${barWidth(game, data.games)}%`;
  return (
    <li className={`border-b border-line-muted ${isOpen ? "bg-accent-soft text-accent-ink" : ""}`}>
      <button
        type="button"
        aria-expanded={isOpen}
        aria-controls={detailsId}
        aria-label={[`${year} Week ${week}`, kind, result].filter(Boolean).join(", ")}
        onClick={onToggle}
        className={`flex min-h-[44px] w-full items-center gap-2 text-left ${focusClass}`}
      >
        <span className="w-[74px] shrink-0 font-mono text-[13px] font-semibold">
          {year} <span className={isOpen ? "" : "text-ink-muted"}>w{week}</span>
        </span>
        <span className="relative h-11 flex-1">
          {winner ? (
            <span
              className={`absolute top-[11px] h-[22px] min-w-[3px] ${
                winner === "left" ? "right-1/2 bg-accent" : "left-1/2 bg-ink"
              }`}
              style={{ width }}
            />
          ) : null}
          <span className="absolute inset-y-0 left-1/2 w-[1.5px] bg-ink" />
        </span>
        <span className={`hidden w-[130px] shrink-0 text-right text-[13px] leading-[1.4] wide:block ${isOpen ? "" : "text-ink-muted"}`}>
          {result}
        </span>
      </button>
      {/* On a wide screen this sits in the page's third column, not under the row. */}
      <div id={detailsId} hidden={!isOpen} style={{ top: panelTop }} className="wider:absolute wider:right-0 wider:w-[340px]">
        {isOpen ? (
          <div className="px-3 pb-2 pt-1.5 wider:rounded-md wider:border-[1.5px] wider:border-line wider:bg-surface wider:p-[18px] wider:text-ink">
            <h3 className="hidden pb-1.5 font-display text-2xl leading-[1.05] wider:block">Selected game</h3>
            <p className="flex justify-between gap-2.5">
              <span className={`${labelClass} !text-current`}>
                {year} · Week {week}
              </span>
              {kind ? <span className="text-[13px] font-semibold leading-[1.4] wider:text-accent-text">{kind}</span> : null}
            </p>
            {(["left", "right"] as const).map((side) => (
              <p key={side} className="flex justify-between gap-2.5 py-[5px]">
                <span>{names[side]}</span>
                <span className="font-mono text-lg font-semibold leading-[1.4]">{formatTeamPoints(game[side], year)}</span>
              </p>
            ))}
            {game.wonOnBench ? (
              <p className="text-[13px] leading-[1.4]">Level game. {result.replace(" on ", " won on ")}.</p>
            ) : null}
            {winner ? null : <p className="text-[13px] leading-[1.4]">This game was a tie.</p>}
            <TextLink to={fantasyPaths.matchup(year, week, data.left.id)}>See the lineups</TextLink>
          </div>
        ) : null}
      </div>
    </li>
  );
}

const WIDE_SCREEN = "(min-width: 1500px)";
const PANEL_GAP = 24;
const PANEL_HEIGHT = 240;

const gameKey = ({ year, week }: PairGame) => `${year}-${week}`;

function GamesByMargin({ data }: { data: PairData }) {
  const { shortName } = useFantasyLeague();
  const [chosenKey, setChosenKey] = useState(gameKey(data.games[0]));
  const [isClosed, setIsClosed] = useState(false);
  const [panelTop, setPanelTop] = useState(0);
  const listRef = useRef<HTMLUListElement>(null);
  // The wide layout always keeps a game at the side, so a game closed on a narrower screen opens again.
  useEffect(() => {
    const wideScreen = window.matchMedia(WIDE_SCREEN);
    const reopen = () => (wideScreen.matches ? setIsClosed(false) : undefined);
    wideScreen.addEventListener("change", reopen);
    return () => wideScreen.removeEventListener("change", reopen);
  }, []);
  const toggle = (key: string) => {
    const isWide = window.matchMedia(WIDE_SCREEN).matches;
    setIsClosed(!isWide && !isClosed && key === chosenKey);
    setChosenKey(key);
    if (!isWide) return;
    // Next to whichever part of the list is on screen. position: sticky can't
    // do it because the site's body hides sideways overflow.
    const section = listRef.current?.closest("section")?.getBoundingClientRect();
    if (section) setPanelTop(Math.max(0, Math.min(PANEL_GAP - section.top, section.height - PANEL_HEIGHT)));
  };
  return (
    <FantasySection title="Every game by margin">
      <p className="flex justify-between gap-3 pl-[82px] text-sm font-semibold leading-[1.4] wide:pr-[138px]">
        <span>
          <span aria-hidden="true">← </span>
          {shortName(data.left.id)} won
        </span>
        <span className="text-right">
          {shortName(data.right.id)} won<span aria-hidden="true"> →</span>
        </span>
      </p>
      <ul ref={listRef}>
        {data.games.map((game) => (
          <GameRow
            key={gameKey(game)}
            game={game}
            data={data}
            isOpen={!isClosed && chosenKey === gameKey(game)}
            onToggle={() => toggle(gameKey(game))}
            panelTop={panelTop}
          />
        ))}
      </ul>
    </FantasySection>
  );
}

function Pair({ data }: { data: PairData }) {
  const { fullName, shortName } = useFantasyLeague();
  const { left, right, games } = data;
  const record = pairRecord(games);
  const names = `${shortName(left.id)} and ${shortName(right.id)}`;
  return (
    <>
      <FantasyPageHeader
        section="managers"
        back={{ to: fantasyPaths.manager(left.id), label: fullName(left.id) }}
        eyebrow={[
          "Head to head",
          games.length ? count(games.length, "game") : null,
          record.ties ? count(record.ties, "tie") : null,
        ]
          .filter(Boolean)
          .join(" · ")}
        title={names}
      >
        <HeaderFaceOff
          scope="all-time"
          scoreType="wins"
          sides={[
            { manager: left, score: record.left, isWinner: record.left > record.right },
            { manager: right, score: record.right, isWinner: record.right > record.left },
          ]}
        />
      </FantasyPageHeader>
      <FantasyPageMain>
        {games.length ? (
          <div className="relative flex flex-col gap-[30px] wide:grid wide:grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)] wide:items-start wide:gap-12 wider:grid-cols-[minmax(0,1fr)_minmax(0,1.7fr)_340px]">
            <StatComparison data={data} />
            <GamesByMargin data={data} />
          </div>
        ) : (
          <>
            <Note>{names} have never played each other.</Note>
            <TextLink to={fantasyPaths.manager(left.id)}>See who {shortName(left.id)} has played</TextLink>
          </>
        )}
      </FantasyPageMain>
    </>
  );
}

export default function HeadToHead() {
  const data = useLoaderData<typeof loader>();
  const { hasError, shortName } = useFantasyLeague();
  if (data.status === "ready" && !hasError) {
    // Keyed so the open game doesn't carry over to the next pair.
    return <Pair key={`${data.left.id}-${data.right.id}`} data={data} />;
  }
  return (
    <>
      <FantasyPageHeader section="managers" title="Head to head" />
      <FantasyPageMain>
        {hasError || data.status === "error" || data.status === "ready" ? (
          <ErrorState message="These managers' games could not be loaded." />
        ) : data.status === "same-manager" ? (
          <>
            <Note>That's {shortName(data.managerId)} twice. Choose two different managers to compare.</Note>
            <TextLink to={fantasyPaths.manager(data.managerId)}>
              Choose an opponent on {shortName(data.managerId)}'s page
            </TextLink>
          </>
        ) : (
          <>
            <Note>Choose two managers to compare. Open a manager, then pick an opponent under "Head to head".</Note>
            <TextLink to={fantasyPaths.managers()}>See every manager</TextLink>
          </>
        )}
      </FantasyPageMain>
    </>
  );
}

export function ErrorBoundary() {
  const error = useRouteError();
  const isMissing = isRouteErrorResponse(error) && error.status === 404;
  return (
    <>
      <FantasyPageHeader section="managers" eyebrow="Head to head" title={isMissing ? "No such manager" : "Head to head"} />
      <FantasyPageMain>
        <ErrorState
          title={isMissing ? "Manager not found" : undefined}
          message={
            isMissing ? "Nobody in the league has one of those numbers." : "These managers' games could not be loaded."
          }
        />
        <TextLink to={fantasyPaths.managers()}>See every manager</TextLink>
      </FantasyPageMain>
    </>
  );
}
