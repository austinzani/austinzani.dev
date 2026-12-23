import { describe, expect, it } from "vitest";
import { moveTiming, moveWhen, weekTimes } from "./move-week";

const when = (year: number, filedWeek: number | null, occurredAt: string | null, duringWeek: number | null = null) =>
  moveWhen(moveTiming({ year, filedWeek, occurredAt, duringWeek }), 17);

describe("the week a move counts from", () => {
  it("goes by when a move went through, not the week it's filed under", () => {
    // Trades filed under Weeks 6, 3 and 7, after those weeks' games.
    expect(when(2022, 6, "2022-10-26T06:12:05Z")).toBe("Before Week 8");
    expect(when(2025, 3, "2025-09-25T06:12:12Z")).toBe("Before Week 4");
    expect(when(2026, 7, "2026-10-27T23:37:23Z")).toBe("Before Week 8");
    // A Wednesday morning waiver claim, saved by Sleeper and by ESPN.
    expect(when(2025, 5, "2025-10-08T07:06:15Z")).toBe("Before Week 6");
    expect(when(2018, 5, "2018-10-03T08:34:35Z")).toBe("Before Week 5");
  });

  it("keeps a week open until Sunday at 1 in New York, summer time or not", () => {
    expect(when(2025, 2, "2025-09-14T16:59:00Z")).toBe("Before Week 2");
    expect(when(2025, 2, "2025-09-14T17:00:00Z")).toBe("Before Week 3");
    expect(when(2026, 13, "2026-12-06T17:55:20Z")).toBe("Before Week 13");
    expect(when(2026, 13, "2026-12-06T18:00:00Z")).toBe("Before Week 14");
    expect(when(2022, 1, "2022-08-28T00:36:00Z")).toBe("Before Week 1");
  });

  it("knows when each week's first game was", () => {
    const kickoff = (year: number, week: number) => new Date(weekTimes(year, week).kickoff).toISOString();
    expect(kickoff(2022, 2)).toBe("2022-09-16T00:20:00.000Z");
    expect(kickoff(2025, 10)).toBe("2025-11-07T01:20:00.000Z");
    expect(kickoff(2025, 13)).toBe("2025-11-27T17:30:00.000Z");
    expect(kickoff(2018, 16)).toBe("2018-12-22T21:30:00.000Z");
    expect(kickoff(2019, 16)).toBe("2019-12-21T18:00:00.000Z");
    expect(kickoff(2020, 16)).toBe("2020-12-25T21:30:00.000Z");
    expect(kickoff(2021, 17)).toBe("2022-01-02T18:00:00.000Z");
    expect(kickoff(2024, 17)).toBe("2024-12-25T18:00:00.000Z");
    expect(kickoff(2026, 1)).toBe("2026-09-10T00:20:00.000Z");
  });

  it("trusts the lineups when they show a move came partway through a week", () => {
    expect(when(2019, 9, "2019-11-03T18:38:08Z", 9)).toBe("During Week 9");
    expect(when(2019, 9, "2019-11-03T18:38:08Z")).toBe("Before Week 10");
  });

  it("says after the last week, and only what's known without a time", () => {
    expect(when(2025, 17, "2026-01-02T12:00:00Z")).toBe("After Week 17");
    expect(when(2025, 6, null)).toBe("Filed in Week 6");
    expect(when(2025, null, null)).toBe("Week not saved");
  });
});
