import { describe, expect, it } from "vitest";
import { managerChart, type ManagerSeason } from "./manager-chart";

const career = (count: number): ManagerSeason[] =>
  Array.from({ length: count }, (_, index) => ({
    year: 2011 + index,
    wins: 7,
    losses: 6,
    playoffs: index % 2 === 0,
    title: false,
  }));

describe("managerChart", () => {
  it("uses tiles for three seasons or fewer", () => {
    expect(managerChart(career(1)).kind).toBe("tiles");
    expect(managerChart(career(3)).kind).toBe("tiles");
  });

  it("shows every season as a bar from 4 to 15", () => {
    const chart = managerChart(career(15));
    expect(chart.kind).toBe("bars");
    expect(chart.seasons).toHaveLength(15);
  });

  it("keeps the last 15 and summarizes the rest past 15", () => {
    const chart = managerChart(career(25));
    if (chart.kind !== "trimmed") throw new Error("expected trimmed");
    expect(chart.seasons.map((season) => season.year)).toEqual(
      Array.from({ length: 15 }, (_, index) => 2021 + index)
    );
    expect(chart.earlier).toEqual({ from: 2011, to: 2020, wins: 70, losses: 60, playoffs: 5 });
  });

  it("sorts seasons oldest first", () => {
    const chart = managerChart(career(5).reverse());
    expect(chart.seasons[0].year).toBe(2011);
  });
});
