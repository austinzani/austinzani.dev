import { useLocation, useNavigate } from "@remix-run/react";
import type { KeyboardEvent, MouseEvent, ReactNode } from "react";
import { Fragment, useCallback, useEffect, useId, useRef, useState } from "react";
import ErrorState from "~/components/ErrorState";
import type { PlayerSeasonData } from "~/routes/fantasy_football.players_.$id_.$season";
import { finishLabel, formatPoints } from "~/utils/fantasy/labels";
import { fantasyPaths } from "~/utils/fantasy/paths";
import { playerHistory, rosterWeeks, type HistoryLine } from "~/utils/fantasy/player-history";
import { nflTeamPlace, positionName, themOrHim } from "~/utils/fantasy/player-page";
import { popUpFromLink, readPopUp, withPopUp, withoutPopUp, type PopUpTarget } from "~/utils/fantasy/player-pop-up";
import { SortChips } from "./controls";
import { TextLink } from "./layout";
import { NflLogo, PlayerPhoto } from "./players";
import { PossibleStartsNote } from "./possible-starts";
import { focusClass, labelClass } from "./styles";
import { useFantasyLeague } from "./use-fantasy-league";

/** In history state when a click opened the pop-up, so closing it can go back. */
const OPENED_HERE = "playerPopUp";

/**
 * A click handler for a whole page. Links from fantasyPaths.player with a
 * season open the pop-up. Any other click, or a click for a new tab, is left alone.
 */
export function usePlayerPopUpLinks() {
  const navigate = useNavigate();
  const { pathname, search } = useLocation();
  return useCallback(
    (event: MouseEvent) => {
      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const link = (event.target as Element).closest("a");
      if (!link || link.target === "_blank" || link.origin !== window.location.origin) return;
      const target = popUpFromLink(link.pathname, link.search);
      if (!target) return;
      event.preventDefault();
      // Safari doesn't focus a clicked link, and focus has to come back to it.
      link.focus({ preventScroll: true });
      navigate({ pathname, search: withPopUp(search, target) }, { state: { [OPENED_HERE]: true }, preventScrollReset: true });
    },
    [navigate, pathname, search]
  );
}

type Loaded = PlayerSeasonData | "missing" | "failed";

function usePlayerSeason({ playerId, season }: PopUpTarget) {
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  useEffect(() => {
    const request = new AbortController();
    setIsLoading(true);
    fetch(fantasyPaths.playerSeasonData(playerId, season), { signal: request.signal })
      .then((response) => response.json())
      .then((data) => setLoaded(data.error ?? data))
      .catch(() => {
        if (!request.signal.aborted) setLoaded("failed");
      })
      .finally(() => {
        if (!request.signal.aborted) setIsLoading(false);
      });
    return () => request.abort();
  }, [playerId, season]);
  return { loaded, isLoading };
}

/** Shows when the address asks for it, over whichever page is open. */
export function PlayerPopUp() {
  const { search } = useLocation();
  const target = readPopUp(search);
  return target ? <PopUp key={target.playerId} target={target} /> : null;
}

function PopUp({ target }: { target: PopUpTarget }) {
  const navigate = useNavigate();
  const location = useLocation();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const isClosing = useRef(false);
  const titleId = useId();
  const ownHref = useRef(fantasyPaths.player(target.playerId, target.season));
  const { loaded, isLoading } = usePlayerSeason(target);
  const data = loaded && typeof loaded === "object" ? loaded : null;

  useEffect(() => {
    const dialog = dialogRef.current;
    const root = document.documentElement;
    const opener = document.activeElement;
    isClosing.current = false;
    if (dialog && !dialog.open) dialog.showModal();
    const { overflow, paddingRight } = root.style;
    const scrollbar = window.innerWidth - root.clientWidth;
    root.style.overflow = "hidden";
    if (scrollbar) root.style.paddingRight = `${scrollbar}px`;
    return () => {
      // The back button already left the pop-up's address, so its close event mustn't go back again.
      isClosing.current = true;
      root.style.overflow = overflow;
      root.style.paddingRight = paddingRight;
      if (dialog?.open) dialog.close();
      // Arriving by link or the back button leaves no opener, so use the link this pop-up belongs to.
      const link =
        opener instanceof HTMLElement && opener.isConnected && opener !== document.body
          ? opener
          : document.querySelector<HTMLElement>(`a[href="${ownHref.current}"]`);
      link?.focus({ preventScroll: true });
    };
  }, []);

  const close = () => {
    if (isClosing.current) return;
    isClosing.current = true;
    if (location.state?.[OPENED_HERE]) navigate(-1);
    else {
      navigate({ pathname: location.pathname, search: withoutPopUp(location.search) }, { replace: true, preventScrollReset: true });
    }
  };

  const chooseSeason = (season: string) =>
    navigate(
      { pathname: location.pathname, search: withPopUp(location.search, { ...target, season: Number(season) }) },
      { replace: true, preventScrollReset: true, state: location.state }
    );

  const keepFocusInside = (event: KeyboardEvent<HTMLDialogElement>) => {
    if (event.key !== "Tab") return;
    const items = event.currentTarget.querySelectorAll<HTMLElement>("a[href], button");
    const [first, last] = [items[0], items[items.length - 1]];
    const leaving = event.shiftKey ? first : last;
    if (document.activeElement !== leaving) return;
    event.preventDefault();
    (event.shiftKey ? last : first)?.focus();
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      aria-busy={isLoading}
      onKeyDown={keepFocusInside}
      onCancel={(event) => {
        event.preventDefault();
        close();
      }}
      onClose={close}
      onClick={(event) => (event.target === event.currentTarget ? close() : undefined)}
      className="mx-0 mb-0 mt-auto max-h-[92dvh] w-full max-w-none overflow-y-auto overscroll-contain rounded-t-[18px] border-[1.5px] border-b-0 border-line bg-surface p-0 text-[15px] leading-[1.4] text-ink backdrop:bg-black/[0.62] wide:m-auto wide:max-w-[960px] wide:rounded-[10px] wide:border-b-[1.5px]"
    >
      <div className="flex flex-col gap-4 px-[18px] pb-3.5 pt-5 wide:px-8 wide:pb-[18px] wide:pt-7">
        <div className="flex items-center gap-3.5">
          {data ? <PlayerPhoto player={data.player} size="popUp" /> : null}
          <div className="min-w-0 flex-1 [overflow-wrap:anywhere]">
            <h2 id={titleId} className="font-display text-[30px] leading-[1.05]">
              {data ? data.player.name : loaded ? "Player" : "Loading player"}
            </h2>
            {data ? <Subtitle data={data} /> : null}
          </div>
          <button
            type="button"
            aria-label="Close"
            onClick={close}
            className={`flex h-11 w-11 shrink-0 items-center justify-center self-start rounded-full border-[1.5px] border-line hover:text-accent-text ${focusClass}`}
          >
            <svg aria-hidden="true" viewBox="0 0 14 14" className="h-3.5 w-3.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
              <path d="M2 2l10 10M12 2L2 12" />
            </svg>
          </button>
        </div>
        {data ? (
          <>
            {data.years.length > 1 ? (
              <SortChips
                label="Season"
                options={data.years.map((year) => ({ value: `${year}`, label: `${year}` }))}
                value={`${target.season}`}
                onChange={chooseSeason}
              />
            ) : null}
            <div className={isLoading ? "opacity-50" : ""}>
              <SeasonBody data={data} />
            </div>
          </>
        ) : loaded ? (
          <ErrorState
            title={loaded === "missing" ? "Player not found" : undefined}
            message={loaded === "missing" ? "There is no such player or season." : "This player could not be loaded."}
          />
        ) : (
          <div aria-hidden="true" className="h-[420px] rounded-md bg-paper-muted" />
        )}
        <div className="flex items-center justify-between gap-4">
          <TextLink to={fantasyPaths.player(target.playerId, data ? data.year : undefined)}>All seasons</TextLink>
          <CopyLink />
        </div>
      </div>
    </dialog>
  );
}

function Subtitle({ data }: { data: PlayerSeasonData }) {
  const { player, nflTeam, year } = data;
  const place = player.position === "DST" ? null : nflTeamPlace(nflTeam, year);
  return (
    <p className="text-[13px] leading-[1.4] text-ink-muted">
      {positionName(player.position)}
      {place ? (
        <>
          , {place}
          <span className="ml-1.5" aria-hidden="true">
            <NflLogo team={nflTeam} />
          </span>
        </>
      ) : null}
    </p>
  );
}

function SeasonBody({ data }: { data: PlayerSeasonData }) {
  const { shortName } = useFantasyLeague();
  const { player, year, rostersKnown } = data;
  const him = themOrHim(player.position);
  const weeks = rosterWeeks(data);
  const history = playerHistory({ ...data, position: player.position, name: shortName });
  const stats = [
    { label: "Finish", value: data.finish === null ? "-" : finishLabel(player.position, data.finish) },
    { label: "Points", value: data.points === null ? "-" : formatPoints(data.points) },
    { label: "As a starter", value: formatPoints(data.startPoints) },
    { label: "Starts", value: data.starts },
  ];
  return (
    <div className="flex flex-col gap-5 wide:grid wide:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] wide:gap-10">
      <div className="flex min-w-0 flex-col gap-3.5">
        <dl className="flex flex-wrap justify-between gap-x-3 gap-y-2">
          {stats.map(({ label, value }) => (
            <div key={label} className="flex flex-col gap-[3px]">
              <dt className={labelClass}>{label}</dt>
              <dd className="font-mono font-semibold">{value}</dd>
            </div>
          ))}
        </dl>
        {data.points === null && data.lastWeek ? (
          <p className="text-[13px] text-ink-muted">No stats in the weeks of the league's {year} season.</p>
        ) : null}
        {weeks.length ? <WeekBars data={{ ...data, weeks }} /> : null}
      </div>
      <div className="flex min-w-0 flex-col gap-1">
        <h3 className="font-display text-[25px] leading-[1.05]">How {player.position === "DST" ? "they" : "he"} moved</h3>
        {history.length ? <History lines={history} /> : null}
        {rostersKnown ? null : (
          <p className="pt-2 text-[13px] leading-[1.4] text-ink-muted">
            {history.length ? "" : `Nobody is known to have drafted or started ${him}. `}
            Only the draft and starters were saved before 2018, so we can't say when or how {him === "them" ? "they" : "he"}{" "}
            changed teams.
          </p>
        )}
        <PossibleStartsNote starts={data.possibleStarts} position={player.position} />
      </div>
    </div>
  );
}

const Key = ({ isStart, children }: { isStart: boolean; children: ReactNode }) => (
  <span className="flex items-center gap-1.5">
    <span className={`h-[13px] w-[13px] border-[1.5px] border-line ${isStart ? "bg-accent" : "bg-surface"}`} />
    {children}
  </span>
);

function WeekBars({ data }: { data: PlayerSeasonData }) {
  const { shortName } = useFantasyLeague();
  const { rostersKnown, lastWeek } = data;
  const best = Math.max(1, ...data.weeks.map((week) => week.points ?? 0));
  const weeks = Array.from({ length: lastWeek }, (_, index) => ({
    number: index + 1,
    entry: data.weeks.find((week) => week.week === index + 1),
  }));
  const spoken = (entry: (typeof weeks)[number]["entry"]) => {
    if (!entry || entry.points === null) return "no points saved";
    const who = entry.managerId === null ? null : shortName(entry.managerId);
    const role = entry.isStarter
      ? `started for ${who}${entry.isInferred ? ", inferred" : ""}`
      : who
      ? `on ${who}'s bench`
      : entry.joinedLaterId
      ? `picked up by ${shortName(entry.joinedLaterId)} after the games`
      : rostersKnown
      ? "on nobody's roster"
      : "no known start";
    return `${formatPoints(entry.points)} points, ${role}`;
  };

  return (
    <>
      <ol aria-label="Points by week" className="flex h-[140px] gap-[3px] font-mono text-[11px] font-semibold leading-[1.4]">
        {weeks.map(({ number, entry }) => (
          <li key={number} className="flex min-w-0 flex-1 flex-col items-center justify-end gap-[3px]">
            <span className="sr-only">
              Week {number}: {spoken(entry)}
            </span>
            {entry && entry.points !== null ? (
              <>
                <span aria-hidden="true">{Math.round(entry.points) || 0}</span>
                <span
                  aria-hidden="true"
                  style={{ height: Math.max(2, (entry.points / best) * 100) }}
                  className={`w-full shrink-0 border-[1.5px] border-line ${entry.isStarter ? "bg-accent" : "bg-surface"}`}
                />
              </>
            ) : null}
            <span aria-hidden="true" className="text-ink-muted">
              {number}
            </span>
          </li>
        ))}
      </ol>
      <p aria-hidden="true" className="flex flex-wrap gap-x-4 gap-y-1 text-[13px] text-ink-muted">
        <Key isStart>Started</Key>
        <Key isStart={false}>{rostersKnown ? "Benched or unrostered" : "No known start"}</Key>
      </p>
    </>
  );
}

const History = ({ lines }: { lines: HistoryLine[] }) => (
  <ol>
    {lines.map(({ when, title, detail }, index) => (
      <li key={index} className="flex gap-3.5 border-b border-dashed border-line-muted py-2">
        <span className="w-[84px] shrink-0 pt-0.5 font-mono text-[12.5px] font-semibold">
          {when.split(" ").map((part, word) => (
            <Fragment key={word}>
              {word ? " " : ""}
              <span className="whitespace-nowrap">{part}</span>
            </Fragment>
          ))}
        </span>
        <span className="min-w-0 [overflow-wrap:anywhere]">
          <span className="block font-semibold">{title}</span>
          {detail ? <span className="block text-[13px] leading-[1.4] text-ink-muted">{detail}</span> : null}
        </span>
      </li>
    ))}
  </ol>
);

function CopyLink() {
  const [result, setResult] = useState<"copied" | "failed" | null>(null);
  const { search } = useLocation();
  useEffect(() => setResult(null), [search]);
  const copy = () =>
    Promise.resolve(navigator.clipboard?.writeText(window.location.href) ?? Promise.reject()).then(
      () => setResult("copied"),
      () => setResult("failed")
    );
  return (
    <button
      type="button"
      onClick={copy}
      className={`min-h-[44px] underline decoration-accent decoration-2 underline-offset-[5px] hover:text-accent-text ${focusClass}`}
    >
      <span aria-live="polite">
        {result === "copied" ? "Link copied" : result === "failed" ? "Couldn't copy" : "Copy link"}
      </span>
    </button>
  );
}
