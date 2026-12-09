/**
 * Meal Windows for the Hot Dog Punishment, in Eastern time.
 *
 * Mirrors the `dog_log` BEFORE INSERT trigger in
 * supabase/migrations/20261209000000_hot_dog_punishment.sql: keep both in step.
 *   breakfast [05:00, 11:00) · lunch [11:00, 16:00) · dinner [16:00, 23:00)
 * Anything else belongs to no window. `mealDate` is the Eastern calendar date.
 */

export type Meal = "breakfast" | "lunch" | "dinner";

export const MEALS: readonly Meal[] = ["breakfast", "lunch", "dinner"];

export const MEAL_TIME_ZONE = "America/New_York";

/** Eastern wall-clock hours each window opens (inclusive) and closes (exclusive). */
export const MEAL_HOURS: Record<Meal, { opens: number; closes: number }> = {
  breakfast: { opens: 5, closes: 11 },
  lunch: { opens: 11, closes: 16 },
  dinner: { opens: 16, closes: 23 },
};

const easternParts = new Intl.DateTimeFormat("en-US", {
  timeZone: MEAL_TIME_ZONE,
  hourCycle: "h23",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
});

type WallClock = {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
};

function toEasternWallClock(instant: Date): WallClock {
  const parts: Record<string, number> = {};
  for (const part of easternParts.formatToParts(instant)) {
    if (part.type !== "literal") {
      parts[part.type] = Number(part.value);
    }
  }
  return {
    year: parts.year,
    month: parts.month,
    day: parts.day,
    hour: parts.hour,
    minute: parts.minute,
    second: parts.second,
  };
}

function pad(value: number) {
  return String(value).padStart(2, "0");
}

/** Eastern calendar date (YYYY-MM-DD) of an instant. */
export function easternDate(at: Date | string): string {
  const wall = toEasternWallClock(new Date(at));
  return `${wall.year}-${pad(wall.month)}-${pad(wall.day)}`;
}

/** The Meal Window an instant falls in (or null) and its Eastern date. */
export function mealWindowFor(at: Date | string): {
  meal: Meal | null;
  mealDate: string;
} {
  const wall = toEasternWallClock(new Date(at));
  const meal =
    MEALS.find(
      (candidate) =>
        wall.hour >= MEAL_HOURS[candidate].opens &&
        wall.hour < MEAL_HOURS[candidate].closes
    ) ?? null;
  return {
    meal,
    mealDate: `${wall.year}-${pad(wall.month)}-${pad(wall.day)}`,
  };
}

function easternOffsetMs(instant: number): number {
  const wall = toEasternWallClock(new Date(instant));
  const wallAsUtc = Date.UTC(
    wall.year,
    wall.month - 1,
    wall.day,
    wall.hour,
    wall.minute,
    wall.second
  );
  return wallAsUtc - Math.floor(instant / 1000) * 1000;
}

/**
 * The UTC instant of an Eastern wall-clock hour on an Eastern date. Window
 * hours (5, 11, 16, 23) never fall in a DST gap, so this is unambiguous.
 */
export function easternWallTimeToUtc(date: string, hour: number): Date {
  const [year, month, day] = date.split("-").map(Number);
  const wallAsUtc = Date.UTC(year, month - 1, day, hour);
  let instant = wallAsUtc - easternOffsetMs(wallAsUtc);
  instant = wallAsUtc - easternOffsetMs(instant);
  return new Date(instant);
}

/** Adds whole days to a YYYY-MM-DD date. */
export function addDays(date: string, days: number): string {
  const [year, month, day] = date.split("-").map(Number);
  const next = new Date(Date.UTC(year, month - 1, day + days));
  return next.toISOString().slice(0, 10);
}
