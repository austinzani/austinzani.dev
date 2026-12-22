import { describe, expect, it } from "vitest";
import { finishLabel, formatPoints, managerName, shortManagerNames } from "./labels";

describe("finishLabel", () => {
  it("joins the position and rank", () => {
    expect(finishLabel("WR", 4)).toBe("WR4");
    expect(finishLabel("DST", 14)).toBe("D/ST14");
  });

  it("shows only the position when there is no rank", () => {
    expect(finishLabel("RB", null)).toBe("RB");
  });
});

describe("formatPoints", () => {
  it("shows one decimal for players and two for teams", () => {
    expect(formatPoints(2301.34)).toBe("2,301.3");
    expect(formatPoints(1928.7, 2)).toBe("1,928.70");
  });

  it("never shows negative zero", () => {
    expect(formatPoints(-0.04)).toBe("0.0");
  });
});

describe("manager names", () => {
  it("capitalizes the stored name", () => {
    expect(managerName("sam jones")).toBe("Sam Jones");
  });

  it("uses first names, with an initial only where two managers share one", () => {
    expect(
      shortManagerNames([
        { id: 1, name: "sam jones" },
        { id: 2, name: "pat smith" },
        { id: 3, name: "pat brown" },
      ])
    ).toEqual({ 1: "Sam", 2: "Pat S", 3: "Pat B" });
  });
});
