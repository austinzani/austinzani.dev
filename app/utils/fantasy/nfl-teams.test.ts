import { describe, expect, it } from "vitest";
import { nflLogoPath, nflTeamName, nflTeamToShow } from "./nfl-teams";

const montgomery = [
  { year: 2019, nfl_team: "CHI" },
  { year: 2025, nfl_team: "DET" },
  { year: 2026, nfl_team: "HOU" },
  { year: 2023, nfl_team: "DET" },
];

describe("nflTeamToShow", () => {
  it("shows that season's team when given a season", () => {
    expect(nflTeamToShow(montgomery, 2025)).toBe("DET");
    expect(nflTeamToShow(montgomery, 2019)).toBe("CHI");
  });

  it("shows the current team without a season", () => {
    expect(nflTeamToShow(montgomery)).toBe("HOU");
  });

  it("shows a retired player's last known team", () => {
    expect(
      nflTeamToShow([
        { year: 2020, nfl_team: "NO" },
        { year: 2021, nfl_team: null },
      ])
    ).toBe("NO");
  });

  it("never borrows another season's team", () => {
    expect(nflTeamToShow(montgomery, 2020)).toBeNull();
    expect(nflTeamToShow([])).toBeNull();
  });

  it("shows the last team of a season with a mid-season move", () => {
    const weeks = [
      { year: 2022, week: 7, nfl_team: "SF" },
      { year: 2022, week: 6, nfl_team: "CAR" },
    ];
    expect(nflTeamToShow(weeks, 2022)).toBe("SF");
  });
});

describe("nflLogoPath and nflTeamName", () => {
  it("knows a team by its code", () => {
    expect(nflLogoPath("DET")).toBe("players/DET.webp");
    expect(nflTeamName("DET")).toBe("Detroit Lions");
  });

  it("has nothing for a missing or unknown team", () => {
    expect(nflLogoPath(null)).toBeNull();
    expect(nflLogoPath("XYZ")).toBeNull();
    expect(nflTeamName("XYZ")).toBeNull();
  });
});
