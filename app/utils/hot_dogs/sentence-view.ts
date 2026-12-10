/**
 * Sentence view: turns a Hot Dog Punishment Sentence, its Dog Logs, its Missed
 * Meals and the current time into everything the upload page and gallery show.
 * Pure: no I/O, no clock reads. Totals are never stored, so they live here.
 */

import {
  addDays,
  easternDate,
  easternWallTimeToUtc,
  MEAL_HOURS,
  MEALS,
  type Meal,
} from "./meal-window";

export type DogLogStatus =
  | "uploaded"
  | "processing"
  | "ready"
  | "failed"
  | "struck";

export type SentenceInput = {
  id: number;
  chestnut_number: number;
  started_at: string | null;
  completed_at: string | null;
};

export type DogLogInput = {
  id: number;
  dog_count: number;
  submitted_at: string;
  meal: Meal | null;
  meal_date: string;
  status: DogLogStatus;
  /** When the Owner struck it; null unless struck. */
  struck_at?: string | null;
};

export type MissedMealInput = {
  meal_date: string;
  meal: Meal;
};

/**
 * - filled: a counting Dog Log arrived inside the window.
 * - missed: the bot shamed it (a `missed_meal` row exists).
 * - open / upcoming: relative to now.
 * - before-start: closed before the Sentence started (or it hasn't started).
 * - closed: required, closed empty, and not (yet) shamed — e.g. its only
 *   Dog Log was struck or failed, which never triggers a shame after the fact.
 * - after-finish: opened after the Sentence completed.
 */
export type WindowState =
  | "filled"
  | "missed"
  | "open"
  | "upcoming"
  | "before-start"
  | "closed"
  | "after-finish";

export type WindowCell = {
  meal: Meal;
  state: WindowState;
  opensAt: string;
  closesAt: string;
  /** submitted_at of the first counting Dog Log in the window. */
  firstLogAt: string | null;
  /** Dogs from every counting Dog Log in the window. */
  dogCount: number;
};

export type DayRow = {
  date: string;
  /** 1-based day of the Sentence; 0 when the Sentence hasn't started. */
  dayNumber: number;
  windows: WindowCell[];
  /** Dogs logged that Eastern day, including outside every window. */
  dogCount: number;
};

/**
 * How a Dog Log shows in the gallery. `uploaded` and `processing` both show as
 * processing: no video yet and not yet posted to the League Chat.
 */
export type DogLogDisplay = "ready" | "processing" | "failed" | "struck";

export type DogLogEntry = {
  id: number;
  submittedAt: string;
  meal: Meal | null;
  mealDate: string;
  dogCount: number;
  display: DogLogDisplay;
  /**
   * Counts toward the total. Struck and failed Dog Logs never do; once the
   * Sentence is served, only Dog Logs counting as of completed_at do.
   */
  counts: boolean;
  /** Submitted after the Sentence was served: shown, never counted. */
  afterFinish: boolean;
  /** Arrived outside every Meal Window: counts, but fills no window. */
  outsideWindow: boolean;
};

export type BiggestMeal = {
  mealDate: string;
  /** null for a Dog Log outside every window, which stands alone. */
  meal: Meal | null;
  dogCount: number;
};

export type SentenceView = {
  chestnutNumber: number;
  total: number;
  remaining: number;
  /** total / chestnutNumber, capped at 1. */
  progress: number;
  isComplete: boolean;
  startedAt: string | null;
  days: DayRow[];
  today: DayRow;
  /** Every Dog Log, newest first, struck and failed included. */
  dogLogs: DogLogEntry[];
  stats: {
    daysServed: number;
    dogLogCount: number;
    missedMealCount: number;
    /** Eastern date the current pace reaches the Chestnut Number. */
    projectedFinishDate: string | null;
    /** Most dogs in one Meal Window, summed across its counting Dog Logs. */
    biggestMeal: BiggestMeal | null;
  };
};

function displayFor(status: DogLogStatus): DogLogDisplay {
  if (status === "uploaded") return "processing";
  return status;
}

function isCounting(dogLog: DogLogInput): boolean {
  return dogLog.status !== "struck" && dogLog.status !== "failed";
}

/**
 * Whether a Dog Log counted at `moment` (League Bot's counting_at): submitted
 * by then and not failed or struck by then. One struck after `moment` still
 * counts; a struck one with no struck_at can't be placed, so it doesn't.
 */
function countedAt(dogLog: DogLogInput, momentMs: number): boolean {
  if (Date.parse(dogLog.submitted_at) > momentMs) return false;
  if (dogLog.status === "struck") {
    return !!dogLog.struck_at && Date.parse(dogLog.struck_at) > momentMs;
  }
  return isCounting(dogLog);
}

const DAY_MS = 24 * 60 * 60 * 1000;

export function buildSentenceView(input: {
  sentence: SentenceInput;
  dogLogs: DogLogInput[];
  missedMeals: MissedMealInput[];
  now: Date;
}): SentenceView {
  const { sentence, missedMeals, now } = input;
  const completedMs = sentence.completed_at
    ? Date.parse(sentence.completed_at)
    : null;
  // Struck and failed Dog Logs never count toward the total or fill a window.
  // A served Sentence's numbers are as of completed_at, as League Bot's
  // celebration: later Dog Logs and later strikes don't change them.
  const counts = (dogLog: DogLogInput) =>
    completedMs === null ? isCounting(dogLog) : countedAt(dogLog, completedMs);
  const counting = input.dogLogs
    .filter(counts)
    .sort((a, b) => Date.parse(a.submitted_at) - Date.parse(b.submitted_at));

  const total = counting.reduce((sum, dogLog) => sum + dogLog.dog_count, 0);
  const chestnutNumber = sentence.chestnut_number;
  const isComplete = sentence.completed_at !== null || total >= chestnutNumber;

  const startedAt =
    sentence.started_at ??
    (input.dogLogs.length > 0
      ? [...input.dogLogs].sort(
          (a, b) => Date.parse(a.submitted_at) - Date.parse(b.submitted_at)
        )[0].submitted_at
      : null);
  const startMs = startedAt ? Date.parse(startedAt) : null;
  const nowMs = now.getTime();

  const missedKeys = new Set(
    missedMeals.map((missed) => `${missed.meal_date}|${missed.meal}`)
  );

  function buildDay(date: string, dayNumber: number): DayRow {
    const windows = MEALS.map((meal): WindowCell => {
      const opens = easternWallTimeToUtc(date, MEAL_HOURS[meal].opens);
      const closes = easternWallTimeToUtc(date, MEAL_HOURS[meal].closes);
      const inWindow = counting.filter(
        (dogLog) => dogLog.meal_date === date && dogLog.meal === meal
      );
      const cell = {
        meal,
        opensAt: opens.toISOString(),
        closesAt: closes.toISOString(),
        firstLogAt: inWindow[0]?.submitted_at ?? null,
        dogCount: inWindow.reduce((sum, dogLog) => sum + dogLog.dog_count, 0),
      };
      return { ...cell, state: windowState(inWindow.length > 0, opens, closes, `${date}|${meal}`) };
    });
    const dogCount = counting
      .filter((dogLog) => dogLog.meal_date === date)
      .reduce((sum, dogLog) => sum + dogLog.dog_count, 0);
    return { date, dayNumber, windows, dogCount };
  }

  function windowState(
    filled: boolean,
    opens: Date,
    closes: Date,
    key: string
  ): WindowState {
    if (filled) return "filled";
    if (missedKeys.has(key)) return "missed";
    if (completedMs !== null && opens.getTime() >= completedMs) {
      return "after-finish";
    }
    if (nowMs < opens.getTime()) return "upcoming";
    if (nowMs < closes.getTime()) return "open";
    if (startMs === null || opens.getTime() < startMs) return "before-start";
    return "closed";
  }

  const days: DayRow[] = [];
  if (startedAt) {
    const lastDate = easternDate(
      new Date(completedMs !== null ? Math.min(completedMs, nowMs) : nowMs)
    );
    let date = easternDate(startedAt);
    for (let dayNumber = 1; date <= lastDate; dayNumber += 1) {
      days.push(buildDay(date, dayNumber));
      date = addDays(date, 1);
    }
  }

  const todayDate = easternDate(now);
  const today =
    days.find((day) => day.date === todayDate) ?? buildDay(todayDate, 0);

  let projectedFinishDate: string | null = null;
  if (!isComplete && startMs !== null && total > 0) {
    const elapsedDays = Math.max((nowMs - startMs) / DAY_MS, 1);
    const dogsPerDay = total / elapsedDays;
    const daysToGo = (chestnutNumber - total) / dogsPerDay;
    projectedFinishDate = easternDate(new Date(nowMs + daysToGo * DAY_MS));
  }

  // A Meal Window's dogs add up; a Dog Log outside every window stands alone.
  const mealTotals = new Map<string, BiggestMeal>();
  for (const dogLog of counting) {
    const key =
      dogLog.meal === null
        ? `log|${dogLog.id}`
        : `${dogLog.meal_date}|${dogLog.meal}`;
    const meal = mealTotals.get(key) ?? {
      mealDate: dogLog.meal_date,
      meal: dogLog.meal,
      dogCount: 0,
    };
    meal.dogCount += dogLog.dog_count;
    mealTotals.set(key, meal);
  }
  let biggestMeal: BiggestMeal | null = null;
  for (const meal of mealTotals.values()) {
    // Ties keep the earliest meal.
    if (biggestMeal === null || meal.dogCount > biggestMeal.dogCount) {
      biggestMeal = meal;
    }
  }

  const dogLogs = [...input.dogLogs]
    .sort((a, b) => Date.parse(b.submitted_at) - Date.parse(a.submitted_at))
    .map(
      (dogLog): DogLogEntry => ({
        id: dogLog.id,
        submittedAt: dogLog.submitted_at,
        meal: dogLog.meal,
        mealDate: dogLog.meal_date,
        dogCount: dogLog.dog_count,
        display: displayFor(dogLog.status),
        counts: counts(dogLog),
        afterFinish:
          completedMs !== null && Date.parse(dogLog.submitted_at) > completedMs,
        outsideWindow: dogLog.meal === null,
      })
    );

  return {
    chestnutNumber,
    total,
    remaining: Math.max(chestnutNumber - total, 0),
    progress: Math.min(total / chestnutNumber, 1),
    isComplete,
    startedAt,
    days,
    today,
    dogLogs,
    stats: {
      daysServed: days.length,
      dogLogCount: counting.length,
      missedMealCount: missedMeals.length,
      projectedFinishDate,
      biggestMeal,
    },
  };
}
