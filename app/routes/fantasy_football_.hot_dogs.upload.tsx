import { json } from "@remix-run/node";
import type {
  ActionFunctionArgs,
  LoaderFunctionArgs,
  MetaFunction,
  SerializeFrom,
} from "@remix-run/node";
import { Link, useFetcher, useLoaderData } from "@remix-run/react";
import { createClient } from "@supabase/supabase-js";
import { useEffect, useRef, useState, type FormEvent } from "react";

import {
  createDogLogUpload,
  loadHotDogGate,
  recordDogLog,
  UPLOADS_UNAVAILABLE,
} from "~/utils/hot_dogs/hot-dogs.server";
import { mealWindowFor, type Meal } from "~/utils/hot_dogs/meal-window";
import type { WindowCell } from "~/utils/hot_dogs/sentence-view";
import {
  checkVideoFile,
  HOT_DOG_BUCKET,
  MAX_DOG_COUNT,
  MIN_DOG_COUNT,
  parseDogCount,
} from "~/utils/hot_dogs/upload-rules";

export const meta: MetaFunction = () => [
  { title: "Log a dog | Fantasy Football" },
  { name: "robots", content: "noindex" },
];

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { member, gate } = await loadHotDogGate(request);
  const headers = member.headers;

  switch (gate.kind) {
    case "none":
      return json({ kind: "none" as const }, { headers });
    case "not-yours":
      return json(
        {
          kind: "not-yours" as const,
          gobblerName: gate.sentence.gobblerName,
        },
        { headers }
      );
    case "served":
      return json(
        {
          kind: "served" as const,
          gobblerName: gate.sentence.gobblerName,
          total: gate.view.total,
          chestnutNumber: gate.view.chestnutNumber,
        },
        { headers }
      );
    case "gobbler":
      return json(
        {
          kind: "gobbler" as const,
          gobblerName: gate.sentence.gobblerName,
          season: gate.sentence.season,
          total: gate.view.total,
          remaining: gate.view.remaining,
          progress: gate.view.progress,
          chestnutNumber: gate.view.chestnutNumber,
          dayNumber: gate.view.today.dayNumber,
          todayWindows: gate.view.today.windows,
        },
        { headers }
      );
  }
};

type ActionData =
  | { intent: "sign"; path: string; token: string; supabaseUrl: string; supabaseAnonKey: string }
  | { intent: "log"; meal: Meal | null; mealDate: string; dogCount: number }
  | { intent: "sign" | "log"; error: string };

export const action = async ({ request }: ActionFunctionArgs) => {
  const { member, gate } = await loadHotDogGate(request);
  const headers = member.headers;
  const form = await request.formData();
  const intent = form.get("intent") === "log" ? "log" : "sign";

  if (gate.kind !== "gobbler") {
    return json<ActionData>(
      { intent, error: "Only the Glizzy Gobbler can log a dog, and only while the Sentence is open." },
      { status: 403, headers }
    );
  }

  if (intent === "sign") {
    const supabaseUrl = process.env.SUPABASE_URL;
    const supabaseAnonKey = process.env.SUPABASE_ANON_KEY;
    if (!supabaseUrl || !supabaseAnonKey) {
      console.error("Dog Log upload: SUPABASE_URL and SUPABASE_ANON_KEY must be set.");
      return json<ActionData>(
        { intent, error: UPLOADS_UNAVAILABLE },
        { status: 500, headers }
      );
    }
    const fileName = String(form.get("fileName") ?? "");
    try {
      const upload = await createDogLogUpload(gate.sentence, fileName);
      return json<ActionData>(
        { intent, ...upload, supabaseUrl, supabaseAnonKey },
        { headers }
      );
    } catch (error) {
      console.error("Dog Log upload URL failed", error);
      return json<ActionData>(
        { intent, error: UPLOADS_UNAVAILABLE },
        { status: 500, headers }
      );
    }
  }

  const dogCount = parseDogCount(form.get("dogCount"));
  if (dogCount === null) {
    return json<ActionData>(
      { intent, error: `Enter a whole number of hot dogs from ${MIN_DOG_COUNT} to ${MAX_DOG_COUNT}.` },
      { status: 400, headers }
    );
  }

  const result = await recordDogLog(
    member,
    gate.sentence,
    String(form.get("path") ?? ""),
    dogCount
  );
  if (!result.ok) {
    return json<ActionData>({ intent, error: result.error }, { status: 400, headers });
  }
  return json<ActionData>(
    { intent, meal: result.meal, mealDate: result.mealDate, dogCount: result.dogCount },
    { headers }
  );
};

const easternTime = new Intl.DateTimeFormat("en-US", {
  timeZone: "America/New_York",
  hour: "numeric",
  minute: "2-digit",
});

function shortTime(iso: string) {
  return easternTime
    .format(new Date(iso))
    .replace(" AM", "a")
    .replace(" PM", "p");
}

function windowCaption(cell: WindowCell) {
  switch (cell.state) {
    case "filled":
      return `Done ${shortTime(cell.firstLogAt ?? cell.opensAt)}`;
    case "open":
      return `Closes ${shortTime(cell.closesAt)}`;
    case "upcoming":
      return `Opens ${shortTime(cell.opensAt)}`;
    case "missed":
      return "Missed";
    case "before-start":
      return "Before start";
    case "after-finish":
      return "Served";
    default:
      return "Closed empty";
  }
}

function MealWindowTile({ cell }: { cell: WindowCell }) {
  const label = cell.meal.toUpperCase();
  if (cell.state === "filled") {
    return (
      <div className="flex flex-col gap-0.5 border-[1.5px] border-ink bg-ink px-2.5 py-2 text-paper">
        <span className="font-mono text-[10px] font-semibold">{label}</span>
        <span className="text-[13px] font-bold">{windowCaption(cell)}</span>
      </div>
    );
  }
  if (cell.state === "open") {
    return (
      <div className="flex flex-col gap-0.5 border-2 border-accent bg-accent-soft px-[9px] py-[7px]">
        <span className="font-mono text-[10px] font-semibold">{label} · NOW</span>
        <span className="text-[13px] font-bold">{windowCaption(cell)}</span>
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-0.5 border-[1.5px] border-dashed border-line px-2.5 py-2 text-ink-muted">
      <span className="font-mono text-[10px] font-semibold">{label}</span>
      <span className="text-[13px] font-medium">{windowCaption(cell)}</span>
    </div>
  );
}

function PageShell({ children }: { children: React.ReactNode }) {
  return (
    <main className="mx-auto flex w-full max-w-md flex-col gap-4 px-5 pb-6 pt-5 font-body text-ink">
      <Link
        to="/fantasy_football"
        className="flex min-h-[44px] items-center gap-1.5 self-start font-mono text-xs font-semibold no-underline hover:text-accent"
      >
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
          <path d="M15 18l-6-6 6-6" />
        </svg>
        FANTASY_FOOTBALL
      </Link>
      {children}
    </main>
  );
}

function Stamp({ children }: { children: React.ReactNode }) {
  return (
    <span className="-rotate-2 self-start border-[1.5px] border-ink bg-accent px-2 py-1 font-mono text-[11px] font-semibold tracking-[0.06em] text-accent-ink">
      {children}
    </span>
  );
}

function GateMessage({ title, body }: { title: string; body: string }) {
  return (
    <PageShell>
      <Stamp>§7.2 · HOT DOG PUNISHMENT</Stamp>
      <h1 className="m-0 font-display text-[46px] font-normal leading-none">{title}</h1>
      <p className="m-0 text-sm leading-relaxed text-ink-muted">{body}</p>
    </PageShell>
  );
}

type Phase = "idle" | "signing" | "uploading" | "logging" | "done";

const DURATION_TIMEOUT_MS = 15_000;

/** The video's length in seconds, or null if the browser can't tell in time. */
function readVideoDuration(file: File): Promise<number | null> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const video = document.createElement("video");
    video.preload = "metadata";
    video.muted = true;
    let settled = false;
    const finish = (value: number | null) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      URL.revokeObjectURL(url);
      video.removeAttribute("src");
      resolve(value);
    };
    const timer = window.setTimeout(() => finish(null), DURATION_TIMEOUT_MS);
    video.onloadedmetadata = () => finish(Number.isFinite(video.duration) ? video.duration : null);
    video.onerror = () => finish(null);
    video.src = url;
  });
}

export default function HotDogUploadPage() {
  const data = useLoaderData<typeof loader>();

  if (data.kind === "none") {
    return (
      <GateMessage
        title="No active Sentence"
        body="Nobody is serving the Hot Dog Punishment right now. Check back after the regular season."
      />
    );
  }
  if (data.kind === "served") {
    return (
      <GateMessage
        title="Sentence served"
        body={`${data.gobblerName} reached the Chestnut Number: ${data.total} / ${data.chestnutNumber}. The upload page is closed.`}
      />
    );
  }
  if (data.kind === "not-yours") {
    return (
      <GateMessage
        title="Not your Sentence"
        body={`Only the Glizzy Gobbler, ${data.gobblerName}, can log a dog here.`}
      />
    );
  }

  return <UploadForm data={data} />;
}

type GobblerData = Extract<SerializeFrom<typeof loader>, { kind: "gobbler" }>;

function UploadForm({ data }: { data: GobblerData }) {
  const signFetcher = useFetcher<typeof action>();
  const logFetcher = useFetcher<typeof action>();
  const fileInput = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [checkingFile, setCheckingFile] = useState(false);
  const [dogCount, setDogCount] = useState(1);
  const [phase, setPhase] = useState<Phase>("idle");
  const [error, setError] = useState<string | null>(null);
  const [confirmation, setConfirmation] = useState<string | null>(null);
  const [uploadSeconds, setUploadSeconds] = useState(0);
  // Fetcher data from a previous submission must not drive the next one.
  const staleSignData = useRef<unknown>(null);
  const staleLogData = useRef<unknown>(null);

  const openWindow = data.todayWindows.find((cell) => cell.state === "open");
  // Hint only: the server stamps the real window from the arrival time.
  const [hintMeal, setHintMeal] = useState<Meal | null>(openWindow?.meal ?? null);
  useEffect(() => {
    setHintMeal(mealWindowFor(new Date()).meal);
  }, []);

  async function handleFileChange(event: React.ChangeEvent<HTMLInputElement>) {
    const picked = event.target.files?.[0] ?? null;
    setConfirmation(null);
    setError(null);
    setFile(null);
    setFileError(null);
    if (!picked) return;
    setCheckingFile(true);
    const durationSeconds = picked.type.startsWith("video/")
      ? await readVideoDuration(picked)
      : null;
    setCheckingFile(false);
    const problem = checkVideoFile({ type: picked.type, size: picked.size, durationSeconds });
    if (problem) {
      setFileError(problem);
      if (fileInput.current) fileInput.current.value = "";
      return;
    }
    setFile(picked);
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!file) {
      setFileError("Record or choose a video first.");
      return;
    }
    setError(null);
    setPhase("signing");
    staleSignData.current = signFetcher.data ?? null;
    staleLogData.current = logFetcher.data ?? null;
    signFetcher.submit({ intent: "sign", fileName: file.name }, { method: "post" });
  }

  // Signed URL issued → upload straight to storage → record the Dog Log.
  useEffect(() => {
    const result = signFetcher.data;
    if (phase !== "signing" || signFetcher.state !== "idle" || !result) return;
    if (result === staleSignData.current) return;
    if ("error" in result) {
      setError(result.error);
      setPhase("idle");
      return;
    }
    if (result.intent !== "sign" || !("token" in result) || !file) return;

    setPhase("uploading");
    const storage = createClient(result.supabaseUrl, result.supabaseAnonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    }).storage;
    storage
      .from(HOT_DOG_BUCKET)
      .uploadToSignedUrl(result.path, result.token, file, { contentType: file.type })
      .then(({ error: uploadError }) => {
        if (uploadError) {
          setError(`Upload failed: ${uploadError.message}. Check your connection and try again.`);
          setPhase("idle");
          return;
        }
        setPhase("logging");
        logFetcher.submit(
          { intent: "log", path: result.path, dogCount: String(dogCount) },
          { method: "post" }
        );
      })
      .catch((uploadError: unknown) => {
        console.error("Dog Log upload failed", uploadError);
        setError("Upload failed: the connection dropped. Check your connection and try again.");
        setPhase("idle");
      });
  }, [signFetcher.data, signFetcher.state, phase, file, dogCount, logFetcher]);

  // Elapsed time while the video uploads. No percentage: the signed-URL upload
  // reports no progress.
  useEffect(() => {
    if (phase !== "uploading") return;
    const startedAt = Date.now();
    setUploadSeconds(0);
    const timer = window.setInterval(() => {
      setUploadSeconds(Math.floor((Date.now() - startedAt) / 1000));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [phase]);

  useEffect(() => {
    const result = logFetcher.data;
    if (phase !== "logging" || logFetcher.state !== "idle" || !result) return;
    if (result === staleLogData.current) return;
    if ("error" in result) {
      setError(result.error);
      setPhase("idle");
      return;
    }
    if (result.intent !== "log" || !("mealDate" in result)) return;
    const dogs = `${result.dogCount} hot dog${result.dogCount === 1 ? "" : "s"}`;
    setConfirmation(
      result.meal
        ? `Logged ${dogs}. It counted for ${result.meal}.`
        : `Logged ${dogs}. It arrived outside every Meal Window, so it counts toward the total but fills no window.`
    );
    setFile(null);
    setDogCount(1);
    if (fileInput.current) fileInput.current.value = "";
    setPhase("done");
  }, [logFetcher.data, logFetcher.state, phase]);

  const busy = phase === "signing" || phase === "uploading" || phase === "logging";
  const submitLabel =
    phase === "signing" ? "Getting ready…"
    : phase === "uploading" ? `Uploading… ${uploadSeconds}s`
    : phase === "logging" ? "Logging…"
    : "Submit to the league";
  const hint = hintMeal;

  return (
    <PageShell>
      <div className="flex flex-col gap-1.5">
        <Stamp>§7.2 · GLIZZY GOBBLER</Stamp>
        <h1 className="m-0 mt-1.5 font-display text-[46px] font-normal leading-none">Log a dog</h1>
      </div>

      <section className="flex flex-col gap-2.5 border-[1.5px] border-ink bg-paper px-4 py-3.5" aria-label="Progress">
        <div className="flex items-baseline gap-2">
          <span className="font-display text-[52px] leading-[0.9]">{data.total}</span>
          <span className="font-display text-[26px] text-ink-muted">/ {data.chestnutNumber}</span>
          <span className="ml-auto text-right font-mono text-[11px] font-semibold text-ink-muted">
            {data.remaining} TO GO
            {data.dayNumber > 0 ? (<><br />DAY {data.dayNumber}</>) : null}
          </span>
        </div>
        <div className="h-2.5 border-[1.5px] border-ink bg-paper-muted">
          <div className="h-full bg-accent" style={{ width: `${(data.progress * 100).toFixed(1)}%` }} />
        </div>
        <span className="text-xs text-ink-muted">
          Chestnut Number: {data.chestnutNumber} (Nathan's, July 4, {data.season})
        </span>
      </section>

      <section className="grid grid-cols-3 gap-2" aria-label="Today's Meal Windows">
        {data.todayWindows.map((cell) => (
          <MealWindowTile key={cell.meal} cell={cell} />
        ))}
      </section>

      <form className="flex flex-col gap-3.5" onSubmit={handleSubmit} noValidate>
        <label htmlFor="video" className="flex cursor-pointer flex-col gap-1.5">
          <span className="font-mono text-xs font-semibold">VIDEO</span>
          <span className="flex h-28 flex-col items-center justify-center gap-2 border-[1.5px] border-dashed border-ink bg-paper px-3 text-center">
            <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
              <rect x="2" y="6" width="14" height="12" rx="2" />
              <path d="M16 10l6-3v10l-6-3z" />
            </svg>
            <span className="text-[15px] font-bold">
              {checkingFile ? "Checking video…" : file ? file.name : "Record or choose a video"}
            </span>
            <span className="text-xs text-ink-muted">Video only · up to 10 min · 500MB</span>
          </span>
          <input
            ref={fileInput}
            id="video"
            name="video"
            type="file"
            accept="video/*"
            className="sr-only"
            onChange={handleFileChange}
            disabled={busy}
          />
        </label>
        {fileError ? (
          <p role="alert" className="m-0 text-sm font-semibold text-red-600">{fileError}</p>
        ) : null}

        <div className="flex flex-col gap-1.5">
          <label htmlFor="count" className="font-mono text-xs font-semibold">HOT DOGS IN THIS VIDEO</label>
          <div className="flex items-stretch border-[1.5px] border-ink bg-paper">
            <button
              type="button"
              aria-label="One fewer"
              className="min-h-[48px] w-14 border-r-[1.5px] border-ink bg-paper-muted text-[22px] disabled:opacity-40"
              onClick={() => setDogCount((count) => Math.max(MIN_DOG_COUNT, count - 1))}
              disabled={busy || dogCount <= MIN_DOG_COUNT}
            >
              −
            </button>
            <input
              id="count"
              name="dogCount"
              type="number"
              inputMode="numeric"
              min={MIN_DOG_COUNT}
              max={MAX_DOG_COUNT}
              step={1}
              value={dogCount}
              onChange={(event) => {
                const parsed = parseDogCount(event.target.value);
                if (parsed !== null) setDogCount(parsed);
              }}
              className="min-w-0 flex-1 border-0 bg-transparent text-center font-display text-[30px]"
              disabled={busy}
            />
            <button
              type="button"
              aria-label="One more"
              className="min-h-[48px] w-14 border-l-[1.5px] border-ink bg-paper-muted text-[22px] disabled:opacity-40"
              onClick={() => setDogCount((count) => Math.min(MAX_DOG_COUNT, count + 1))}
              disabled={busy || dogCount >= MAX_DOG_COUNT}
            >
              +
            </button>
          </div>
        </div>

        <button
          type="submit"
          disabled={busy || checkingFile}
          className="min-h-[52px] border-[1.5px] border-ink bg-accent font-body text-[17px] font-bold text-accent-ink shadow-[4px_4px_0_var(--color-ink)] disabled:opacity-60"
        >
          {submitLabel}
        </button>
        {phase === "uploading" ? (
          <p role="status" className="m-0 text-sm font-semibold">
            Uploading… keep this page open. {uploadSeconds}s
          </p>
        ) : null}
        {error ? (
          <p role="alert" className="m-0 text-sm font-semibold text-red-600">{error}</p>
        ) : null}
      </form>

      {confirmation ? (
        <p role="status" className="m-0 border-[1.5px] border-ink bg-accent-soft px-3 py-2.5 text-sm font-semibold">
          {confirmation}
        </p>
      ) : (
        <p className="m-0 text-xs leading-[1.45] text-ink-muted">
          {hint ? (
            <>This counts for <strong className="text-ink">{hint}</strong>. </>
          ) : (
            <>Right now is outside every Meal Window: it counts toward the total but fills no window. </>
          )}
          The window is set by when the video arrives. It posts to the League Chat once it's processed.
        </p>
      )}
    </PageShell>
  );
}
