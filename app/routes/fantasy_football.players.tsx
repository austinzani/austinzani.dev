import type { LoaderFunctionArgs } from "@remix-run/node";
import type { ShouldRevalidateFunction } from "@remix-run/react";
import { Form, useLoaderData, useNavigation, useSearchParams } from "@remix-run/react";
import type { CSSProperties } from "react";
import { useEffect, useRef, useState } from "react";

import ErrorState from "~/components/ErrorState";
import {
  FantasyPageHeader,
  FantasyPageMain,
  Note,
  PillButton,
  PlayerRow,
  SortChips,
  focusClass,
  useFantasyLeague,
  useUrlChoice,
} from "~/components/FantasyParts";
import { getPreview } from "~/og/index.server";
import { previewMeta } from "~/og/meta";
import type { FantasyShellHandle } from "~/routes/fantasy_football";
import { finishLabel } from "~/utils/fantasy/labels";
import { count } from "~/utils/fantasy/league-home";
import { fantasyPaths } from "~/utils/fantasy/paths";
import { searchText } from "~/utils/fantasy/player-page";
import { withoutPopUp } from "~/utils/fantasy/player-pop-up";
import supabase from "~/utils/supabase";

export const handle: FantasyShellHandle = { pageHeader: true };

const PAGE_SIZE = 24;
/** The most player_search returns at once. */
const MAX_ROWS = 100;
const positions = ["all", "QB", "RB", "WR", "TE", "K", "DST"] as const;

async function findPlayers(name: string, position: string | null, shown: number) {
  const pages = await Promise.all(
    Array.from({ length: Math.ceil(shown / MAX_ROWS) }, (_, page) =>
      supabase.rpc("player_search", {
        name_query: name,
        position_filter: position ?? undefined,
        page_size: Math.min(MAX_ROWS, shown - page * MAX_ROWS),
        page_offset: page * MAX_ROWS,
      })
    )
  );
  const error = pages.find((page) => page.error)?.error;
  if (error) throw error;
  return pages.flatMap((page) => page.data ?? []);
}

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const params = new URL(request.url).searchParams;
  const typed = (params.get("name") ?? "").slice(0, 80);
  const position = positions.slice(1).find((value) => value === params.get("position")) ?? null;
  const shown = Math.min(Math.max(Number.parseInt(params.get("show") ?? "", 10) || PAGE_SIZE, PAGE_SIZE), 3000);
  const preview = getPreview(request, "league");

  try {
    const name = searchText(typed);
    // The search ignores punctuation, so only punctuation would match everyone.
    const isBlank = Boolean(name) && !/[a-z0-9]/i.test(name);
    let players = isBlank ? [] : await findPlayers(name, position, shown);
    const shorter = searchText(typed, true);
    if (!players.length && !isBlank && shorter !== name) players = await findPlayers(shorter, position, shown);
    return { preview: await preview, typed, hasError: false, players, total: players[0]?.total_count ?? 0 };
  } catch (error) {
    console.error("Players could not be loaded:", error);
    return { preview: await preview, typed, hasError: true, players: [], total: 0 };
  }
};

export const meta = previewMeta("Players | Fantasy Football");

export const shouldRevalidate: ShouldRevalidateFunction = ({ currentUrl, nextUrl, defaultShouldRevalidate }) =>
  currentUrl.search !== nextUrl.search && withoutPopUp(currentUrl.search) === withoutPopUp(nextUrl.search)
    ? false
    : defaultShouldRevalidate;

function NameSearch() {
  const [params, setParams] = useSearchParams();
  const inUrl = params.get("name") ?? "";
  const [typed, setTyped] = useState(inUrl);
  const sent = useRef(inUrl);
  const setParamsRef = useRef(setParams);
  setParamsRef.current = setParams;

  // The address can change without typing, as with the back button.
  useEffect(() => {
    if (inUrl === sent.current) return;
    sent.current = inUrl;
    setTyped(inUrl);
  }, [inUrl]);

  const send = (name: string) => {
    if (name === sent.current) return;
    sent.current = name;
    setParamsRef.current(
      (current) => {
        const next = new URLSearchParams(current);
        next.delete("show");
        if (name) next.set("name", name);
        else next.delete("name");
        return next;
      },
      { replace: true, preventScrollReset: true }
    );
  };

  useEffect(() => {
    const timer = setTimeout(() => send(typed.trim()), 250);
    return () => clearTimeout(timer);
  }, [typed]);

  return (
    <Form
      role="search"
      className="flex flex-col gap-3.5 wide:max-w-[560px]"
      onSubmit={(event) => {
        event.preventDefault();
        send(typed.trim());
      }}
    >
      <label htmlFor="player-name" className="font-semibold">
        Find a player
      </label>
      <input
        id="player-name"
        type="search"
        name="name"
        value={typed}
        onChange={(event) => setTyped(event.target.value)}
        placeholder="Name"
        autoComplete="off"
        autoCorrect="off"
        spellCheck={false}
        maxLength={80}
        className={`h-[50px] w-full rounded-md border-[1.5px] border-line bg-surface px-3.5 text-base text-ink placeholder:text-ink-muted ${focusClass}`}
      />
    </Form>
  );
}

export default function Players() {
  const { typed, hasError, players, total } = useLoaderData<typeof loader>();
  const { hasError: hasNoLeague } = useFantasyLeague();
  const [params, setParams] = useSearchParams();
  const [position] = useUrlChoice("position", positions);
  const isLoading = useNavigation().state === "loading";
  const listRef = useRef<HTMLDivElement>(null);
  const focusFrom = useRef<number | null>(null);

  const change = (param: "position" | "show", value: string | null) =>
    setParams(
      (current) => {
        const next = new URLSearchParams(current);
        next.delete("show");
        if (value === null) next.delete(param);
        else next.set(param, value);
        return next;
      },
      { replace: true, preventScrollReset: true }
    );

  // The button can go away once pressed, so keyboard focus moves to the first player it added.
  useEffect(() => {
    const from = focusFrom.current;
    if (from === null || players.length <= from) return;
    focusFrom.current = null;
    listRef.current?.querySelectorAll("a")[from]?.focus({ preventScroll: true });
  }, [players.length]);

  const blocks = Array.from({ length: Math.ceil(players.length / PAGE_SIZE) }, (_, index) => index * PAGE_SIZE);
  const left = total - players.length;
  const isRanked = !typed;
  const hasProblem = hasError || hasNoLeague;

  return (
    <>
      <FantasyPageHeader section="players" eyebrow="Every starter since 2011" title="Players" />
      <FantasyPageMain>
        <div className="flex flex-col gap-[18px]">
          <NameSearch />
          <SortChips
            label="Position"
            options={positions.map((value) => ({ value, label: value === "all" ? "All" : finishLabel(value, null) }))}
            value={position}
            onChange={(value) => change("position", value === "all" ? null : value)}
          />
          <p className="text-[13px] leading-[1.4] text-ink-muted">
            {typed ? "Closest names first, then most points as a starter." : "Ranked by points as a starter."} The label is
            each player's best season finish.
          </p>
          <p aria-live="polite" className={typed && !hasProblem ? "text-[13px] font-semibold" : "sr-only"}>
            {hasProblem ? "" : count(total, "player")}
          </p>
          {hasProblem ? (
            <ErrorState message="The players could not be loaded." />
          ) : players.length ? null : (
            <Note>No known starter{position === "all" ? "" : " at that position"} matches that name.</Note>
          )}
          <div ref={listRef} aria-busy={isLoading}>
            {blocks.map((start) => {
              const block = players.slice(start, start + PAGE_SIZE);
              return (
                <div
                  key={start}
                  style={{ "--two": Math.ceil(block.length / 2), "--three": Math.ceil(block.length / 3) } as CSSProperties}
                  className="grid gap-x-12 wide:grid-flow-col wide:grid-cols-2 wide:[grid-template-rows:repeat(var(--two),auto)] wider:grid-cols-3 wider:[grid-template-rows:repeat(var(--three),auto)]"
                >
                  {block.map((player, index) => (
                    <PlayerRow
                      key={player.player_id}
                      to={fantasyPaths.player(player.player_id)}
                      rank={isRanked ? start + index + 1 : undefined}
                      player={{
                        name: player.player_name,
                        position: player.position,
                        headshotPath: player.headshot_path,
                        nflTeam: player.nfl_team,
                      }}
                      detail={
                        <>
                          <span className="font-mono font-semibold">{finishLabel(player.position, player.best_finish)}</span>
                          {player.best_finish_year ? ` in ${player.best_finish_year}` : ""}, {count(player.managers, "manager")}
                        </>
                      }
                      points={player.start_points}
                      pointsNote={count(player.starts, "start")}
                    />
                  ))}
                </div>
              );
            })}
          </div>
          {left > 0 && !hasProblem ? (
            <PillButton
              fullWidth
              onClick={() => {
                focusFrom.current = players.length;
                change("show", `${players.length + PAGE_SIZE}`);
              }}
            >
              Load {Math.min(left, PAGE_SIZE)} more
            </PillButton>
          ) : null}
        </div>
      </FantasyPageMain>
    </>
  );
}
