import { weekRanges } from "./week-ranges";

const hour = 3_600_000;

const newYorkClock = new Intl.DateTimeFormat("en-US", {
  timeZone: "America/New_York",
  hourCycle: "h23",
  year: "numeric",
  month: "numeric",
  day: "numeric",
  hour: "numeric",
  minute: "numeric",
});

/** A time in New York as a timestamp. Day 0 or 35 rolls into the month before or after. */
function newYork(year: number, month: number, day: number, hours: number, minutes = 0) {
  const asUtc = Date.UTC(year, month - 1, day, hours, minutes);
  const parts = Object.fromEntries(newYorkClock.formatToParts(asUtc + 5 * hour).map(({ type, value }) => [type, Number(value)]));
  // Five hours behind in winter. In summer the clock there reads an hour later than asked.
  const shown = Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute);
  return asUtc + 5 * hour - (shown - asUtc);
}

/** Weeks that didn't open on Thursday night or Thanksgiving: days from Thursday, then the hour and minute. */
const otherOpeners: Record<string, readonly [number, number, number]> = {
  "2018-16": [2, 16, 30],
  "2019-16": [2, 13, 0],
  "2020-6": [3, 13, 0],
  "2020-13": [3, 13, 0],
  "2020-16": [1, 16, 30],
  "2021-17": [3, 13, 0],
  "2024-17": [-1, 13, 0],
  "2025-17": [0, 13, 0],
  "2026-1": [-1, 20, 20],
  "2026-12": [-1, 20, 0],
};

/**
 * When a week's first game and first Sunday games kick off, and when it's over. Week 1
 * starts the Thursday after Labor Day. fantasy_week_times in the database is the same.
 */
export function weekTimes(year: number, week: number) {
  const laborDay = 1 + ((8 - new Date(Date.UTC(year, 8, 1)).getUTCDay()) % 7);
  const thursday = laborDay + 3 + 7 * (week - 1);
  const date = new Date(Date.UTC(year, 8, thursday));
  const isThanksgiving = date.getUTCMonth() === 10 && date.getUTCDate() >= 22 && date.getUTCDate() <= 28;
  const [days, hours, minutes] = otherOpeners[`${year}-${week}`] ?? (isThanksgiving ? [0, 12, 30] : [0, 20, 20]);
  return {
    kickoff: newYork(year, 9, thursday + days, hours, minutes),
    sunday: newYork(year, 9, thursday + 3, 13),
    over: newYork(year, 9, thursday + 5, 8),
  };
}

/** The first week whose Sunday games were still to come. */
export function nextWeek(year: number, at: number) {
  let week = 1;
  while (week < 30 && at >= weekTimes(year, week).sunday) week++;
  return week;
}

type MoveTimingInput = {
  year: number;
  /** The week the move is saved under. Some went through after that week's games. */
  filedWeek: number | null;
  occurredAt: string | null;
  /** The week the move came partway through, when that week's lineups show it did. */
  duringWeek: number | null;
};

export type MoveTiming = {
  /** The first week the new team could use the player, or the filed week when the move has no time. */
  week: number | null;
  kind: "before" | "during" | "filed";
};

/**
 * The first week a move counted for, from the time it went through. A week is open
 * until its Sunday games, or for longer if its lineups show a later player moved.
 */
export function moveTiming({ year, filedWeek, occurredAt, duringWeek }: MoveTimingInput): MoveTiming {
  if (!occurredAt) return { week: filedWeek, kind: "filed" };
  if (duringWeek !== null) return { week: duringWeek, kind: "during" };
  return { week: nextWeek(year, Date.parse(occurredAt)), kind: "before" };
}

/** "Before Week 7". `totalWeeks` is the league's last week, played or not. */
export function moveWhen({ week, kind }: MoveTiming, totalWeeks: number) {
  if (week === null) return "Week not saved";
  if (kind === "filed") return `Filed in ${weekRanges([week])}`;
  if (week > totalWeeks) return `After ${weekRanges([totalWeeks])}`;
  return `${kind === "during" ? "During" : "Before"} ${weekRanges([week])}`;
}
