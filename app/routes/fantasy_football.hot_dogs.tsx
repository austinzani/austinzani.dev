import { json } from "@remix-run/node";
import type { HeadersFunction, LoaderFunctionArgs, MetaFunction, SerializeFrom } from "@remix-run/node";
import { useLoaderData, useRevalidator } from "@remix-run/react";
import { useRef, useState } from "react";

import type { FantasyShellHandle } from "~/routes/fantasy_football";
import { loadSentenceGallery } from "~/utils/hot_dogs/hot-dogs.server";
import { MEAL_TIME_ZONE, mealWindowFor, type Meal } from "~/utils/hot_dogs/meal-window";
import type { WindowCell } from "~/utils/hot_dogs/sentence-view";

export const meta: MetaFunction = () => [
  { title: "Hot Dogs | Fantasy Football" },
  { name: "robots", content: "noindex" },
];

// The gallery brings its own header instead of the archive hero.
export const handle: FantasyShellHandle = { ownHeader: true };

// Signed video links are per-request; never cache the page.
const CACHE_CONTROL = "private, no-store";

export const headers: HeadersFunction = ({ loaderHeaders }) => ({
  "Cache-Control": loaderHeaders.get("Cache-Control") ?? CACHE_CONTROL,
});

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { member, gallery } = await loadSentenceGallery(request);
  const headers = new Headers(member.headers);
  headers.set("Cache-Control", CACHE_CONTROL);
  return json(gallery, { headers });
};

type Gallery = NonNullable<SerializeFrom<typeof loader>>;
type Entry = Gallery["view"]["dogLogs"][number];

// The mockup's 1180px column; same gutters as the rest of the archive.
const contentClass = "mx-auto w-full max-w-[1180px] px-[clamp(18px,5vw,64px)]";

const MEAL_LABEL: Record<Meal, string> = {
  breakfast: "Breakfast",
  lunch: "Lunch",
  dinner: "Dinner",
};

function formatInstant(at: string, options: Intl.DateTimeFormatOptions) {
  return new Intl.DateTimeFormat("en-US", { timeZone: MEAL_TIME_ZONE, ...options }).format(
    new Date(at)
  );
}

/** "8:12a" */
function shortTime(at: string) {
  return formatInstant(at, { hour: "numeric", minute: "2-digit" })
    .replace(/\s?AM$/, "a")
    .replace(/\s?PM$/, "p");
}

/** Formats an Eastern calendar date (YYYY-MM-DD). */
function formatDate(date: string, options: Intl.DateTimeFormatOptions) {
  return new Intl.DateTimeFormat("en-US", { timeZone: "UTC", ...options }).format(
    new Date(`${date}T12:00:00Z`)
  );
}

/** "0:24" */
function formatLength(seconds: number) {
  const whole = Math.round(seconds);
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
}

const pill = "inline-block px-2 py-1 text-[12.5px] font-semibold";

function WindowPill({ cell }: { cell: WindowCell }) {
  switch (cell.state) {
    case "filled":
      return (
        <span className={`${pill} bg-ink text-paper`}>
          {cell.firstLogAt ? shortTime(cell.firstLogAt) : ""} · ×{cell.dogCount}
        </span>
      );
    case "missed":
      return (
        <span className={`${pill} border-[1.5px] border-accent bg-accent-soft text-accent-ink line-through`}>
          Missed
        </span>
      );
    case "open":
      return <span className={`${pill} border-2 border-accent text-ink`}>Open now</span>;
    case "upcoming":
      return (
        <span className={`${pill} border-[1.5px] border-dashed border-ink-muted text-ink-muted`}>
          Opens {shortTime(cell.opensAt)}
        </span>
      );
    case "before-start":
      return <span className={`${pill} text-ink-muted`}>Before start</span>;
    case "after-finish":
      return <span className={`${pill} text-ink-muted`}>After finish</span>;
    case "closed":
      return <span className={`${pill} text-ink-muted`}>Closed</span>;
  }
}

const tag = "font-mono text-[10.5px] font-semibold px-1.5 py-0.5";

function EntryTag({ entry }: { entry: Entry }) {
  if (entry.display === "struck") {
    return <span className={`${tag} bg-ink text-paper`}>STRUCK</span>;
  }
  if (entry.display === "failed") {
    return <span className={`${tag} bg-ink text-paper`}>FAILED</span>;
  }
  if (entry.display === "processing") {
    return <span className={`${tag} border border-dashed border-ink-muted text-ink-muted`}>PROCESSING</span>;
  }
  if (entry.outsideWindow) {
    return <span className={`${tag} bg-accent-soft text-accent-ink`}>LATE NIGHT</span>;
  }
  return <span className={`${tag} bg-paper-muted text-ink-muted`}>ON TIME</span>;
}

function DogLogCard({ entry, media }: { entry: Entry; media: Gallery["media"][number] | undefined }) {
  const [playing, setPlaying] = useState(false);
  const revalidator = useRevalidator();
  // A signed link expires after an hour: fetch fresh ones, once per card so a
  // video that is really broken can't loop.
  const refreshed = useRef(false);
  function refreshLinks() {
    if (refreshed.current || revalidator.state !== "idle") return;
    refreshed.current = true;
    revalidator.revalidate();
  }
  const meal = entry.meal ? MEAL_LABEL[entry.meal] : "No window";
  const when = formatInstant(entry.submittedAt, {
    weekday: "short",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).replace(",", "").replace(",", " ·");
  const videoUrl = entry.display === "ready" ? media?.videoUrl : null;

  let stage: JSX.Element;
  if (videoUrl && playing) {
    stage = (
      <video
        src={videoUrl}
        poster={media?.posterUrl ?? undefined}
        controls
        autoPlay
        playsInline
        onError={refreshLinks}
        className="h-full w-full bg-black object-contain"
      />
    );
  } else if (videoUrl) {
    stage = (
      <button
        type="button"
        aria-label={`Play ${meal} video from ${when}`}
        onClick={() => setPlaying(true)}
        className="group relative flex h-full w-full items-center justify-center bg-zinc-800 focus-visible:outline-none"
      >
        {media?.posterUrl ? (
          <img
            src={media.posterUrl}
            alt=""
            loading="lazy"
            decoding="async"
            className="absolute inset-0 h-full w-full object-cover"
          />
        ) : null}
        {media?.durationSeconds ? (
          <span className="absolute bottom-2.5 left-2.5 bg-black/75 px-1.5 py-[3px] font-mono text-[11px] font-semibold text-white">
            {formatLength(media.durationSeconds)}
          </span>
        ) : null}
        <span className="relative flex h-14 w-14 items-center justify-center rounded-full border-[1.5px] border-ink bg-accent group-focus-visible:outline group-focus-visible:outline-[3px] group-focus-visible:outline-offset-4 group-focus-visible:outline-accent">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="#0a0a0a" aria-hidden="true">
            <path d="M8 5v14l11-7z" />
          </svg>
        </span>
      </button>
    );
  } else {
    const message =
      entry.display === "processing"
        ? "Processing — video coming soon"
        : entry.display === "failed"
          ? "Video failed to process"
          : entry.display === "struck"
            ? "Struck by the Commissioner"
            : "Video unavailable";
    stage = (
      <div className="flex h-full w-full items-center justify-center bg-zinc-800 p-4 text-center font-mono text-[11px] font-semibold uppercase text-white">
        {message}
      </div>
    );
  }

  return (
    <article className={`flex flex-col border-[1.5px] border-ink ${entry.counts ? "bg-paper" : "bg-paper-muted"}`}>
      <div className="aspect-square border-b-[1.5px] border-ink">{stage}</div>
      <div className="flex flex-col gap-1.5 px-3.5 py-3">
        <div className="flex items-center gap-2">
          <span className={`text-base font-bold ${entry.counts ? "" : "text-ink-muted"}`}>{meal}</span>
          <EntryTag entry={entry} />
          <span
            className={`ml-auto font-display text-[28px] leading-none ${entry.counts ? "" : "text-ink-muted line-through"}`}
          >
            ×{entry.dogCount}
          </span>
        </div>
        <span className="text-[13px] text-ink-muted">
          {when}
          {entry.afterFinish ? " · after the Sentence was served" : entry.counts ? "" : " · doesn't count"}
        </span>
      </div>
    </article>
  );
}

function Stat({
  label,
  value,
  dark = false,
  className = "",
}: {
  label: string;
  value: string;
  dark?: boolean;
  className?: string;
}) {
  return (
    <div className={`flex min-w-0 flex-col gap-1 px-5 py-[18px] ${dark ? "bg-ink" : "bg-paper"} ${className}`}>
      <span className={`font-mono text-[11px] font-semibold ${dark ? "text-accent-soft" : "text-ink-muted"}`}>{label}</span>
      <span className={`font-display text-[44px] leading-none ${dark ? "text-accent" : ""}`}>{value}</span>
    </div>
  );
}

export default function HotDogGallery() {
  const gallery = useLoaderData<typeof loader>();

  if (!gallery) {
    return (
      <main className={`${contentClass} py-16`}>
        <h1 className="font-display text-5xl">No Sentence yet</h1>
        <p className="mt-3 max-w-xl text-ink-muted">
          Nobody is serving the Hot Dog Punishment right now. Check back after the season's last-place finisher is
          sentenced.
        </p>
      </main>
    );
  }

  const { sentence, view, media } = gallery;
  const filled = Math.min(view.total, view.chestnutNumber);
  const startWindow = view.startedAt ? mealWindowFor(view.startedAt) : null;
  const started = view.startedAt
    ? `Sentence started ${formatInstant(view.startedAt, { weekday: "short", month: "short", day: "numeric" })}${
        startWindow?.meal ? ` at ${startWindow.meal}` : ""
      }.`
    : "The Sentence starts with the first Dog Log.";
  const finish = view.isComplete
    ? sentence.completedAt
      ? formatInstant(sentence.completedAt, { month: "short", day: "numeric" })
      : "Done"
    : view.stats.projectedFinishDate
      ? formatDate(view.stats.projectedFinishDate, { month: "short", day: "numeric" })
      : "—";
  const biggest = view.stats.biggestMeal ? `×${view.stats.biggestMeal.dogCount}` : "—";

  return (
    <main className={`${contentClass} flex flex-col gap-8 py-8 font-body text-ink`}>
      <header className="flex flex-wrap items-end justify-between gap-6">
        <div className="flex min-w-0 flex-[1_1_520px] flex-col gap-2.5">
          <span className="-rotate-[1.5deg] self-start border-[1.5px] border-ink bg-accent px-2 py-1 font-mono text-[11px] font-semibold tracking-[0.06em] text-accent-ink">
            {view.isComplete ? "SENTENCE SERVED" : "§7.2 · LAST-PLACE HOT DOG PUNISHMENT"} · {sentence.season}
          </span>
          <h1 className="m-0 font-display text-[clamp(48px,9vw,76px)] font-normal leading-[0.95]">
            {sentence.gobblerName}'s Sentence
          </h1>
          <p className="m-0 max-w-[620px] text-base leading-normal text-ink-muted">
            {view.isComplete
              ? `Sentence served: ${view.total} hot dogs on video, matching Joey Chestnut's ${view.chestnutNumber} from Nathan's on July 4, ${sentence.season}. `
              : `A hot dog at every meal, on video, until the total matches Joey Chestnut's ${view.chestnutNumber} from Nathan's on July 4, ${sentence.season}. `}
            {started}
          </p>
        </div>
        <div className="flex items-baseline gap-2.5">
          <span className="font-display text-[clamp(80px,14vw,120px)] leading-[0.8]">{view.total}</span>
          <span className="font-display text-5xl text-ink-muted">/ {view.chestnutNumber}</span>
        </div>
      </header>

      <section aria-label="Tally" className="flex flex-col gap-2.5">
        <div
          role="img"
          aria-label={`${view.total} of ${view.chestnutNumber} hot dogs`}
          className="grid gap-[3px] sm:gap-[5px]"
          style={{ gridTemplateColumns: `repeat(${Math.ceil(view.chestnutNumber / 2)}, minmax(0, 1fr))` }}
        >
          {Array.from({ length: view.chestnutNumber }, (_, index) => (
            <span
              key={index}
              aria-hidden="true"
              className={`block h-[22px] border-[1.5px] ${index < filled ? "border-ink bg-accent" : "border-line-muted bg-paper"}`}
            />
          ))}
        </div>
        <div className="flex justify-between font-mono text-[11px] font-semibold text-ink-muted">
          <span>EACH BLOCK = ONE HOT DOG</span>
          <span>{view.isComplete ? "SENTENCE SERVED" : `${view.remaining} TO GO`}</span>
        </div>
      </section>

      {/* The 1.5px gaps show the ink background as rules between tiles. */}
      <section className="grid grid-cols-2 gap-[1.5px] border-[1.5px] border-ink bg-ink md:grid-cols-5">
        <Stat label="DAYS SERVED" value={String(view.stats.daysServed)} />
        <Stat label="DOG LOGS" value={String(view.stats.dogLogCount)} />
        <Stat label="BIGGEST MEAL" value={biggest} />
        <Stat label={view.isComplete ? "FINISHED" : "PACE TO FINISH"} value={finish} />
        <Stat label="MISSED MEALS" value={String(view.stats.missedMealCount)}
          dark
          className="col-span-2 md:col-span-1"
        />
      </section>

      <section className="flex flex-col gap-3.5">
        <h2 className="m-0 font-display text-4xl font-normal">Meal Windows</h2>
        {view.days.length === 0 ? (
          <p className="text-ink-muted">No days served yet.</p>
        ) : (
          <div className="overflow-x-auto border-[1.5px] border-ink bg-paper">
            <table className="w-full min-w-[640px] border-collapse text-sm">
              <thead>
                <tr className="bg-paper-muted text-left font-mono text-[11px]">
                  <th className="border-b-[1.5px] border-ink px-3.5 py-2.5">DAY</th>
                  <th className="border-b-[1.5px] border-ink px-3.5 py-2.5">BREAKFAST 5a–11a</th>
                  <th className="border-b-[1.5px] border-ink px-3.5 py-2.5">LUNCH 11a–4p</th>
                  <th className="border-b-[1.5px] border-ink px-3.5 py-2.5">DINNER 4p–11p</th>
                  <th className="border-b-[1.5px] border-ink px-3.5 py-2.5 text-right">DOGS</th>
                </tr>
              </thead>
              <tbody>
                {[...view.days].reverse().map((day) => (
                  <tr key={day.date} className="border-b border-line-muted">
                    <td className="whitespace-nowrap px-3.5 py-2.5 font-bold">
                      {formatDate(day.date, { weekday: "short", month: "short", day: "numeric" }).replace(",", "")}
                    </td>
                    {day.windows.map((cell) => (
                      <td key={cell.meal} className="whitespace-nowrap px-3.5 py-2">
                        <WindowPill cell={cell} />
                      </td>
                    ))}
                    <td className="px-3.5 py-2.5 text-right font-mono font-semibold">{day.dogCount}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="flex flex-col gap-3.5">
        <div className="flex flex-wrap items-baseline justify-between gap-3">
          <h2 className="m-0 font-display text-4xl font-normal">Dog Logs</h2>
          <span className="font-mono text-[11px] font-semibold text-ink-muted">NEWEST FIRST · TAP TO PLAY</span>
        </div>
        {view.dogLogs.length === 0 ? (
          <p className="text-ink-muted">No Dog Logs yet.</p>
        ) : (
          <div className="grid grid-cols-[repeat(auto-fill,minmax(260px,1fr))] gap-[18px]">
            {view.dogLogs.map((entry) => (
              <DogLogCard key={entry.id} entry={entry} media={media[entry.id]} />
            ))}
          </div>
        )}
      </section>
    </main>
  );
}
