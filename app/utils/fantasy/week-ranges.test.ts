import { describe, expect, it } from "vitest";
import { weekRanges } from "./week-ranges";

describe("weekRanges", () => {
  it("joins runs of weeks", () => {
    expect(weekRanges([1, 2, 3, 4, 5, 9, 10, 11, 12])).toBe("Weeks 1-5, 9-12");
  });

  it("keeps lone weeks on their own", () => {
    expect(weekRanges([1, 9, 10, 14, 15])).toBe("Weeks 1, 9-10, 14-15");
  });

  it("says Week for a single week", () => {
    expect(weekRanges([12])).toBe("Week 12");
    expect(weekRanges([12, 12])).toBe("Week 12");
  });

  it("sorts by number and ignores repeats", () => {
    expect(weekRanges([10, 2, 9, 2, 1])).toBe("Weeks 1-2, 9-10");
  });

  it("is empty when there are no weeks", () => {
    expect(weekRanges([])).toBe("");
    expect(weekRanges(null)).toBe("");
  });
});
