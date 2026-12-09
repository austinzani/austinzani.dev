import { describe, expect, it } from "vitest";

import { buildSentenceView, type DogLogInput } from "./sentence-view";

// All times are UTC; December is EST (UTC-5).
const sentence = {
  id: 1,
  chestnut_number: 66,
  started_at: "2026-12-07T13:12:00Z", // 08:12 Dec 7, breakfast
  completed_at: null,
};

function log(
  id: number,
  submitted_at: string,
  meal: DogLogInput["meal"],
  meal_date: string,
  dog_count: number,
  status: DogLogInput["status"] = "ready"
): DogLogInput {
  return { id, submitted_at, meal, meal_date, dog_count, status };
}

const dogLogs = [
  log(1, "2026-12-07T13:12:00Z", "breakfast", "2026-12-07", 3),
  log(2, "2026-12-07T22:00:00Z", "dinner", "2026-12-07", 2),
  log(3, "2026-12-08T17:30:00Z", "lunch", "2026-12-08", 4, "struck"),
  log(4, "2026-12-08T22:30:00Z", "dinner", "2026-12-08", 2, "uploaded"),
  log(5, "2026-12-09T05:00:00Z", null, "2026-12-09", 1, "processing"), // 00:00, outside every window
  log(6, "2026-12-09T13:00:00Z", "breakfast", "2026-12-09", 2),
  log(7, "2026-12-08T17:45:00Z", "lunch", "2026-12-08", 5, "failed"),
];

const missedMeals = [
  { meal_date: "2026-12-07", meal: "lunch" as const },
  { meal_date: "2026-12-08", meal: "breakfast" as const },
];

const now = new Date("2026-12-09T17:00:00Z"); // 12:00 Dec 9, lunch open

function states(day: { windows: { state: string }[] }) {
  return day.windows.map((window) => window.state);
}

describe("buildSentenceView", () => {
  const view = buildSentenceView({ sentence, dogLogs, missedMeals, now });

  it("totals every Dog Log except struck and failed ones", () => {
    expect(view.total).toBe(10);
    expect(view.remaining).toBe(56);
    expect(view.chestnutNumber).toBe(66);
    expect(view.isComplete).toBe(false);
  });

  it("builds one row per day served with each window's state", () => {
    expect(view.days.map((day) => [day.date, day.dayNumber])).toEqual([
      ["2026-12-07", 1],
      ["2026-12-08", 2],
      ["2026-12-09", 3],
    ]);
    expect(states(view.days[0])).toEqual(["filled", "missed", "filled"]);
    // The struck and failed lunch Dog Logs don't fill it; no Missed Meal row
    // exists, so it stays closed.
    expect(states(view.days[1])).toEqual(["missed", "closed", "filled"]);
    expect(states(view.days[2])).toEqual(["filled", "open", "upcoming"]);
  });

  it("records when and how many dogs filled a window", () => {
    expect(view.days[0].windows[0]).toMatchObject({
      meal: "breakfast",
      state: "filled",
      firstLogAt: "2026-12-07T13:12:00Z",
      dogCount: 3,
    });
    expect(view.today.windows[1]).toMatchObject({
      meal: "lunch",
      state: "open",
      closesAt: "2026-12-09T21:00:00.000Z",
    });
    expect(view.today.date).toBe("2026-12-09");
  });

  it("reports stats and a projected finish by pace", () => {
    expect(view.stats).toEqual({
      daysServed: 3,
      dogLogCount: 5,
      missedMealCount: 2,
      // 10 dogs over 2.158 days → 56 more takes ~12.09 days → Dec 21.
      projectedFinishDate: "2026-12-21",
    });
  });

  it("marks windows before the first Dog Log as before-start", () => {
    const lateStart = buildSentenceView({
      sentence: { ...sentence, started_at: "2026-12-07T22:00:00Z" },
      dogLogs: [log(1, "2026-12-07T22:00:00Z", "dinner", "2026-12-07", 1)],
      missedMeals: [],
      now: new Date("2026-12-08T01:00:00Z"),
    });
    expect(states(lateStart.days[0])).toEqual([
      "before-start",
      "before-start",
      "filled",
    ]);
  });

  it("never lets a late Dog Log fill a window that already closed", () => {
    const late = buildSentenceView({
      sentence,
      dogLogs: [
        log(1, "2026-12-07T13:12:00Z", "breakfast", "2026-12-07", 1),
        log(2, "2026-12-08T04:30:00Z", null, "2026-12-07", 2), // 23:30 Dec 7
      ],
      missedMeals: [],
      now: new Date("2026-12-08T05:00:00Z"),
    });
    expect(states(late.days[0])).toEqual(["filled", "closed", "closed"]);
    expect(late.total).toBe(3);
  });

  it("shows today's windows before the Sentence starts", () => {
    const fresh = buildSentenceView({
      sentence: { ...sentence, started_at: null },
      dogLogs: [],
      missedMeals: [],
      now,
    });
    expect(fresh.total).toBe(0);
    expect(fresh.days).toEqual([]);
    expect(states(fresh.today)).toEqual(["before-start", "open", "upcoming"]);
    expect(fresh.stats).toEqual({
      daysServed: 0,
      dogLogCount: 0,
      missedMealCount: 0,
      projectedFinishDate: null,
    });
  });

  it("ends at completion, shows the overshoot and projects nothing", () => {
    const done = buildSentenceView({
      sentence: {
        ...sentence,
        chestnut_number: 4,
        completed_at: "2026-12-07T22:00:00Z",
      },
      dogLogs: dogLogs.slice(0, 2),
      missedMeals: [],
      now,
    });
    expect(done.total).toBe(5);
    expect(done.remaining).toBe(0);
    expect(done.isComplete).toBe(true);
    expect(done.days.map((day) => day.date)).toEqual(["2026-12-07"]);
    expect(done.stats.projectedFinishDate).toBeNull();
  });
});
