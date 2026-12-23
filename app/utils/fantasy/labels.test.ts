import { describe, expect, it } from "vitest";
import { finishLabel, formatPoints, listText, managerName, ordinal, placeWord, shortManagerNames } from "./labels";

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

describe("words", () => {
  it("writes lists and places", () => {
    expect(listText(["A"])).toBe("A");
    expect(listText(["A", "B"])).toBe("A and B");
    expect(listText(["A", "B", "C"])).toBe("A, B, and C");
    expect([1, 2, 3, 4, 11, 12, 13, 21].map(ordinal)).toEqual(["1st", "2nd", "3rd", "4th", "11th", "12th", "13th", "21st"]);
    expect(placeWord(2)).toBe("second");
    expect(placeWord(12)).toBe("12th");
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
