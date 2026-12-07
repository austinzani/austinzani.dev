import { Link } from "@remix-run/react";
import { useEffect, useState } from "react";
import Icon from "~/components/Icon";
import { GiftBow, GiftPaper, wrapForDay } from "~/components/GiftWrap";
import { countdownRevealDay } from "~/utils/album-of-the-year";
import { createNewDateInTimeZone } from "~/utils/helpers";
import { withAlpha, type StoryPanel } from "~/utils/story-panel";
import type { Database } from "../../../db_types";

type AlbumRow = Database["public"]["Tables"]["albums_of_the_year"]["Row"];

const CREAM = "#fff6ec";
const INK = "#19130d";

type StoryChromeProps = {
  /** Slides in the story, including a trailing wrapped gift. */
  total: number;
  /** Zero-based slide being shown. */
  current: number;
  closeHref: string;
  /** Sit the progress bars on a dark pill, for busy backgrounds. */
  pill?: boolean;
};

/** Progress bars and the close button along the top of a story page. */
function StoryChrome({
  total,
  current,
  closeHref,
  pill = false,
}: StoryChromeProps) {
  return (
    <div className="pointer-events-none absolute inset-x-0 top-0 z-20 flex items-center gap-2.5 py-2.5 pl-4 pr-3">
      <div
        className={`flex flex-1 gap-[3px] ${
          pill
            ? "rounded-full bg-black/[0.45] px-3 py-2.5"
            : "drop-shadow-[0_1px_2px_rgba(0,0,0,0.6)]"
        }`}
        role="img"
        aria-label={`Album ${current + 1} of ${total}`}
      >
        {Array.from({ length: total }, (_, i) => (
          <span
            key={i}
            className={`h-[3px] flex-1 rounded-full ${
              i < current
                ? "bg-white/75"
                : i === current
                ? "bg-white"
                : "bg-white/[0.35]"
            }`}
          />
        ))}
      </div>
      <Link
        to={closeHref}
        // Full load so Safari drops the story's toolbar colour.
        reloadDocument
        aria-label="Close story"
        className="pointer-events-auto flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-black/[0.45] text-white transition active:scale-95"
      >
        <svg
          viewBox="0 0 24 24"
          className="h-[18px] w-[18px]"
          fill="none"
          stroke="currentColor"
          strokeWidth={2}
          strokeLinecap="round"
          aria-hidden="true"
        >
          <path d="M6 6l12 12M18 6 6 18" />
        </svg>
      </Link>
    </div>
  );
}

type StoryNavProps = {
  onPrev: () => void;
  /** Omitted on the last slide. */
  onNext?: () => void;
  /** Chevron colours. */
  fg: string;
  bg: string;
};

const Chevron = ({ d }: { d: string }) => (
  <svg
    viewBox="0 0 24 24"
    className="h-5 w-5"
    fill="none"
    stroke="currentColor"
    strokeWidth={2.2}
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d={d} />
  </svg>
);

/**
 * Tap zones: the left 30% of the 500px story column goes back, the rest goes
 * forward. On wider screens the zones stretch to the window edges, split at
 * the same point, and chevron buttons sit either side of the column.
 */
function StoryNav({ onPrev, onNext, fg, bg }: StoryNavProps) {
  const chevron =
    "fixed top-1/2 z-30 hidden h-12 w-12 -translate-y-1/2 items-center justify-center rounded-full border transition hover:scale-105 active:scale-95 md:flex";
  const chevronStyle = {
    color: fg,
    background: bg,
    borderColor: withAlpha(fg, 0.2),
  };
  return (
    <>
      <button
        type="button"
        onClick={onPrev}
        aria-label="Previous album"
        className="absolute inset-y-0 left-0 z-10 w-[30%] sm:fixed sm:w-[calc(50%-100px)]"
      />
      {onNext ? (
        <button
          type="button"
          onClick={onNext}
          aria-label="Next album"
          className="absolute inset-y-0 right-0 z-10 w-[70%] sm:fixed sm:w-[calc(50%+100px)]"
        />
      ) : null}
      <button
        type="button"
        onClick={onPrev}
        aria-label="Previous album"
        className={`${chevron} left-[calc(50%-250px-72px)]`}
        style={chevronStyle}
      >
        <Chevron d="M15 5l-7 7 7 7" />
      </button>
      {onNext ? (
        <button
          type="button"
          onClick={onNext}
          aria-label="Next album"
          className={`${chevron} right-[calc(50%-250px-72px)]`}
          style={chevronStyle}
        >
          <Chevron d="M9 5l7 7-7 7" />
        </button>
      ) : null}
    </>
  );
}

type StoryAlbumPageProps = StoryChromeProps & {
  album: AlbumRow;
  panel: StoryPanel;
  shareUrl: string;
  onPrev: () => void;
  onNext: () => void;
};

/**
 * One revealed album: the cover edge to edge, then the details on a panel
 * coloured from the cover, with the listen and share buttons in a dock that
 * stays above the browser toolbar while the note scrolls.
 *
 * Tapping anywhere on the left 30% goes back and the rest goes forward. On
 * wider screens, where the page usually fits, it is centred vertically.
 */
export function StoryAlbumPage({
  album,
  panel,
  shareUrl,
  onPrev,
  onNext,
  ...chrome
}: StoryAlbumPageProps) {
  const ink = panel.light ? INK : CREAM;
  const muted = withAlpha(ink, 0.72);

  return (
    <div className="flex min-h-[100dvh] w-full flex-col sm:justify-center">
      <article
        className="relative mx-auto flex w-full max-w-[500px] flex-1 flex-col sm:flex-none"
        style={{ color: ink }}
      >
        {/* The tap zones cover the text too; only the close button and the
          dock sit above them. */}
        <StoryNav
          onPrev={onPrev}
          onNext={onNext}
          fg={ink}
          bg={withAlpha(ink, 0.1)}
        />

        <div className="relative aspect-square w-full shrink-0 overflow-hidden">
          <img
            src={album.album_art_url}
            alt={`${album.album} album artwork`}
            className="absolute inset-0 h-full w-full object-cover"
          />
          <StoryChrome {...chrome} />
        </div>

        {/* On touch screens the dock is fixed, so bottom padding keeps the end
          of the note clear of it. */}
        <div className="relative flex-1 px-[22px] pb-28 pt-3.5 sm:flex-none desk:pb-5">
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -top-10 right-4 font-display text-[124px] leading-[0.8] tracking-[-0.04em] text-accent"
          >
            {album.rank}
          </span>
          <p
            className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em]"
            style={{ color: muted }}
          >
            Top 25 / {album.year}
          </p>
          <h1 className="mt-1.5 max-w-[62%] font-display text-[34px] leading-none tracking-[-0.01em]">
            {album.album}
          </h1>
          <p className="mt-1.5 text-sm font-medium" style={{ color: muted }}>
            {album.artist}
          </p>
          {album.blurb ? (
            <p
              className="mt-[18px] whitespace-pre-line text-[15px] leading-normal"
              style={{ color: withAlpha(ink, 0.88) }}
            >
              {album.blurb}
            </p>
          ) : null}
        </div>

        <StoryDock album={album} panel={panel} ink={ink} shareUrl={shareUrl} />
      </article>
    </div>
  );
}

type StoryDockProps = {
  album: AlbumRow;
  panel: StoryPanel;
  ink: string;
  shareUrl: string;
};

function StoryDock({ album, panel, ink, shareUrl }: StoryDockProps) {
  const [copied, setCopied] = useState(false);
  useEffect(() => setCopied(false), [album.id]);

  // Prefer the native share sheet; copy the link where there isn't one.
  const share = async () => {
    if (typeof navigator.share === "function") {
      try {
        await navigator.share({
          title: `${album.album} by ${album.artist}`,
          url: shareUrl,
        });
      } catch {
        // Dismissing the sheet throws; nothing to do.
      }
      return;
    }
    await navigator.clipboard?.writeText(shareUrl);
    setCopied(true);
  };

  const links = [
    {
      key: "apple",
      href: album.apple_link,
      label: "Listen on Apple Music",
      icon: "apple",
      prefix: "fab",
    },
    {
      key: "spotify",
      href: album.spotify_link,
      label: "Listen on Spotify",
      icon: "spotify",
      prefix: "fab",
    },
    {
      key: "vinyl",
      href: album.vinyl_link,
      label: "Buy on vinyl",
      icon: "record-vinyl",
      prefix: "fas",
    },
  ] as const;

  return (
    // Touch screens: fixed, always above the toolbar, with the note padded to
    // clear it. Desktop: it follows the note, then sticks above the bottom
    // edge when the page runs long. (On touch, sticky let Safari's floating
    // toolbar push the dock over the last line.) Either
    // way it stays 10px off the edge: Safari paints the strip under its
    // address bar solid when a fixed or sticky element touches the bottom,
    // which would hide the note scrolling underneath.
    <div className="pointer-events-none fixed inset-x-0 bottom-[calc(10px+env(safe-area-inset-bottom))] z-30 mx-auto w-full max-w-[500px] px-3.5 desk:sticky desk:bottom-2.5 desk:mb-2.5">
      <div
        className="pointer-events-auto flex items-center gap-1.5 rounded-full border p-1.5 shadow-[0_10px_30px_rgba(0,0,0,0.28)] backdrop-blur-xl backdrop-saturate-150"
        // Glass: the note shows through, blurred. The tint is a background
        // image, not a background colour, because Safari fills the strip under
        // its address bar with the colour of a fixed element at the bottom of
        // the screen, which would hide the page scrolling beneath the bar.
        style={{
          backgroundImage: `linear-gradient(${withAlpha(
            panel.panel,
            0.62
          )}, ${withAlpha(panel.panel, 0.62)})`,
          borderColor: withAlpha(ink, 0.16),
        }}
      >
        {links.map((link) =>
          link.href ? (
            <a
              key={link.key}
              href={link.href}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={link.label}
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full transition active:scale-95"
              style={{ background: withAlpha(ink, 0.1) }}
            >
              <Icon name={link.icon} prefix={link.prefix} className="h-5 w-5" />
            </a>
          ) : null
        )}
        <button
          type="button"
          onClick={share}
          className="flex h-11 flex-1 items-center justify-center gap-2 rounded-full bg-accent font-mono text-xs font-semibold uppercase tracking-[0.1em] text-[#19130d] transition active:scale-[0.98]"
        >
          <Icon name="arrow-up-from-bracket" className="h-4 w-4" />
          {copied ? "Copied" : "Share"}
        </button>
      </div>
    </div>
  );
}

/** "Opens in" as days / hours / minutes until midnight Eastern on Dec `day`. */
function GiftCountdown({ year, day }: { year: number; day: number }) {
  // Rendered client-side only so server and browser clocks can't disagree.
  const [ms, setMs] = useState<number | null>(null);

  useEffect(() => {
    // Both dates are Eastern wall-clock times, so the difference is right.
    const tick = () =>
      setMs(
        new Date(year, 11, day).getTime() -
          createNewDateInTimeZone("America/New_York").getTime()
      );
    tick();
    const id = window.setInterval(tick, 30_000);
    return () => window.clearInterval(id);
  }, [year, day]);

  if (ms !== null && ms <= 0) {
    return (
      <p className="py-3 font-mono text-sm font-semibold uppercase tracking-[0.1em]">
        Opening now. Refresh
      </p>
    );
  }

  const mins = ms === null ? null : Math.ceil(ms / 60000);
  const parts = [
    { unit: "Days", value: mins === null ? null : Math.floor(mins / 1440) },
    {
      unit: "Hrs",
      value: mins === null ? null : Math.floor((mins % 1440) / 60),
    },
    { unit: "Min", value: mins === null ? null : mins % 60 },
  ];

  return (
    <div className="grid w-full grid-cols-3 border-y-[1.5px] border-dashed border-[#b9aa96] py-2">
      {parts.map((part, i) => (
        <div key={part.unit} className="flex flex-col items-center gap-0.5">
          <span
            className={`font-mono text-2xl font-semibold ${
              i === 2 ? "text-[#b85d00]" : ""
            }`}
          >
            {part.value === null ? "--" : String(part.value).padStart(2, "0")}
          </span>
          <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.1em] text-zinc-700">
            {part.unit}
          </span>
        </div>
      ))}
    </div>
  );
}

type StoryGiftPageProps = StoryChromeProps & {
  /** The still-wrapped album's rank. */
  rank: number;
  year: number;
  onPrev: () => void;
};

/** The next album still wrapped: its paper edge to edge, a bow, and a tag. */
export function StoryGiftPage({
  rank,
  year,
  onPrev,
  ...chrome
}: StoryGiftPageProps) {
  const day = countdownRevealDay(rank);
  const wrap = wrapForDay(day);
  const weekday = new Date(year, 11, day).toLocaleDateString("en-US", {
    weekday: "short",
  });
  const remaining = rank - 1;
  const edge = withAlpha(wrap.shade, 0.5);

  return (
    <article
      className="relative min-h-[max(100dvh,600px)] w-full overflow-hidden"
      style={{ background: wrap.base, color: INK }}
    >
      <GiftPaper
        day={day}
        scale={2.6}
        className="absolute inset-0 h-full w-full"
      />
      <div
        aria-hidden="true"
        className="absolute inset-x-0 top-[170px] h-11"
        style={{
          background: wrap.ribbon,
          boxShadow: `inset 0 2px 0 ${edge}, inset 0 -2px 0 ${edge}`,
        }}
      />

      <div className="relative mx-auto min-h-[max(100dvh,600px)] w-full max-w-[500px]">
        <div
          aria-hidden="true"
          className="absolute inset-y-0 left-1/2 w-11 -translate-x-1/2"
          style={{
            background: wrap.ribbon,
            boxShadow: `inset 2px 0 0 ${edge}, inset -2px 0 0 ${edge}`,
          }}
        />
        <div
          aria-hidden="true"
          className="absolute left-1/2 top-[205px] h-[111px] w-[1.5px] -translate-x-1/2"
          style={{ background: INK }}
        />
        <GiftBow
          day={day}
          className="absolute left-[calc(50%-79px)] top-[135px] h-[141px] w-[158px]"
        />

        <StoryNav onPrev={onPrev} fg={INK} bg={CREAM} />
        <StoryChrome {...chrome} pill />

        <div
          className="absolute left-1/2 top-[304px] flex w-[290px] flex-col items-center rounded-[14px] border-2 border-[#19130d] bg-[#fff6ec] px-[22px] pb-[18px] pt-8 text-center shadow-[0_18px_40px_rgba(0,0,0,0.35)]"
          style={{
            transform: "translateX(-50%) rotate(-3deg)",
            transformOrigin: "50% 12px",
          }}
        >
          <span
            aria-hidden="true"
            className="absolute left-1/2 top-2.5 h-3 w-3 -translate-x-1/2 rounded-full border-2 border-[#19130d]"
            style={{ background: wrap.base }}
          />
          <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-zinc-700">
            No. {rank} · Do not open until
          </p>
          <h1 className="mt-2 font-display text-[46px] leading-none">
            {weekday}, Dec {day}
          </h1>
          <div className="mt-3 w-full">
            <GiftCountdown year={year} day={day} />
          </div>
          <p className="mt-2.5 text-[13px] leading-snug text-zinc-700">
            Unwraps at midnight Eastern.{" "}
            {remaining > 0
              ? `${remaining} more to go after this one.`
              : `The last one in the ${year} countdown.`}
          </p>
        </div>
      </div>
    </article>
  );
}
