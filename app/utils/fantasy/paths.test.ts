import { describe, expect, it } from "vitest";
import { fantasyPaths } from "./paths";

describe("fantasyPaths", () => {
  it("keeps the links that already exist", () => {
    expect(fantasyPaths.league()).toBe("/fantasy_football");
    expect(fantasyPaths.season(2025)).toBe("/fantasy_football/season/2025");
    expect(fantasyPaths.manager(18)).toBe("/fantasy_football/manager/18");
    expect(fantasyPaths.headToHead(18, 29)).toBe(
      "/fantasy_football/head_to_head?team_one=18&team_two=29"
    );
  });

  it("leaves out options that aren't set", () => {
    expect(fantasyPaths.games(2025)).toBe("/fantasy_football/season/2025/games");
    expect(fantasyPaths.games(2025, { week: 10 })).toBe("/fantasy_football/season/2025/games?week=10");
    expect(fantasyPaths.player(7)).toBe("/fantasy_football/players/7");
    expect(fantasyPaths.player(7, 2025)).toBe("/fantasy_football/players/7?season=2025");
  });

  it("opens the draft on one manager's team", () => {
    expect(fantasyPaths.draft(2025, { managerId: 30 })).toBe(
      "/fantasy_football/season/2025/draft?view=team&manager=30"
    );
  });
});
