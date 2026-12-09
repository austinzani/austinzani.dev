import { describe, expect, it } from "vitest";

import { easternWallTimeToUtc, mealWindowFor } from "./meal-window";

// Inputs are UTC instants. December is EST (UTC-5); July is EDT (UTC-4).
describe("mealWindowFor (Eastern Meal Windows)", () => {
  it.each([
    ["2026-12-09T09:59:00Z", null, "2026-12-09"], // 04:59 EST
    ["2026-12-09T10:00:00Z", "breakfast", "2026-12-09"], // 05:00
    ["2026-12-09T15:59:59Z", "breakfast", "2026-12-09"], // 10:59:59
    ["2026-12-09T16:00:00Z", "lunch", "2026-12-09"], // 11:00
    ["2026-12-09T20:59:00Z", "lunch", "2026-12-09"], // 15:59
    ["2026-12-09T21:00:00Z", "dinner", "2026-12-09"], // 16:00
    ["2026-12-10T03:59:00Z", "dinner", "2026-12-09"], // 22:59 on the 9th
    ["2026-12-10T04:00:00Z", null, "2026-12-09"], // 23:00 on the 9th
    ["2026-12-10T05:30:00Z", null, "2026-12-10"], // 00:30 on the 10th
  ])("EST: %s → %s on %s", (at, meal, mealDate) => {
    expect(mealWindowFor(at)).toEqual({ meal, mealDate });
  });

  it.each([
    ["2026-07-04T08:59:00Z", null, "2026-07-04"], // 04:59 EDT
    ["2026-07-04T09:00:00Z", "breakfast", "2026-07-04"], // 05:00 EDT
    ["2026-07-04T15:00:00Z", "lunch", "2026-07-04"], // 11:00 EDT
    ["2026-07-04T20:00:00Z", "dinner", "2026-07-04"], // 16:00 EDT
    ["2026-07-05T02:59:00Z", "dinner", "2026-07-04"], // 22:59 EDT
    ["2026-07-05T03:00:00Z", null, "2026-07-04"], // 23:00 EDT
  ])("EDT: %s → %s on %s", (at, meal, mealDate) => {
    expect(mealWindowFor(at)).toEqual({ meal, mealDate });
  });

  it("follows the DST switch days by wall clock", () => {
    // 2026-03-08 spring forward: 05:00 EDT = 09:00Z.
    expect(mealWindowFor("2026-03-08T09:00:00Z").meal).toBe("breakfast");
    expect(mealWindowFor("2026-03-08T08:59:00Z").meal).toBeNull();
    // 2026-11-01 fall back: 05:00 EST = 10:00Z; 09:30Z is 04:30 EST.
    expect(mealWindowFor("2026-11-01T10:00:00Z").meal).toBe("breakfast");
    expect(mealWindowFor("2026-11-01T09:30:00Z").meal).toBeNull();
  });

  it("accepts Date instances", () => {
    expect(mealWindowFor(new Date("2026-12-09T17:00:00Z"))).toEqual({
      meal: "lunch",
      mealDate: "2026-12-09",
    });
  });
});

describe("easternWallTimeToUtc", () => {
  it("converts Eastern wall times in EST and EDT", () => {
    expect(easternWallTimeToUtc("2026-12-09", 11).toISOString()).toBe(
      "2026-12-09T16:00:00.000Z"
    );
    expect(easternWallTimeToUtc("2026-07-04", 23).toISOString()).toBe(
      "2026-07-05T03:00:00.000Z"
    );
    expect(easternWallTimeToUtc("2026-03-08", 5).toISOString()).toBe(
      "2026-03-08T09:00:00.000Z"
    );
  });
});
