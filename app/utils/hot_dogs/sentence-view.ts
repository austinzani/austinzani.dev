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
  stats: {
    daysServed: number;
    dogLogCount: number;
    missedMealCount: number;
    /** Eastern date the current pace reaches the Chestnut Number. */
    projectedFinishDate: string | null;
  };
};

const DAY_MS = 24 * 60 * 60 * 1000;

export function buildSentenceView(input: {
  sentence: SentenceInput;
  dogLogs: DogLogInput[];
  missedMeals: MissedMealInput[];
  now: Date;
}): SentenceView {
  const { sentence, missedMeals, now } = input;
  // Struck and failed Dog Logs never count toward the total or fill a window.
  const counting = input.dogLogs
    .filter((dogLog) => dogLog.status !== "struck" && dogLog.status !== "failed")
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
  const completedMs = sentence.completed_at
    ? Date.parse(sentence.completed_at)
    : null;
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

  return {
    chestnutNumber,
    total,
    remaining: Math.max(chestnutNumber - total, 0),
    progress: Math.min(total / chestnutNumber, 1),
    isComplete,
    startedAt,
    days,
    today,
    stats: {
      daysServed: days.length,
      dogLogCount: counting.length,
      missedMealCount: missedMeals.length,
      projectedFinishDate,
    },
  };
}
