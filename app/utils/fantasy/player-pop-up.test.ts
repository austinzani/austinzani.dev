import { describe, expect, it } from "vitest";
import { popUpFromLink, readPopUp, withoutPopUp, withPopUp } from "./player-pop-up";

describe("player pop-up address", () => {
  it("opens over a page without losing its other choices", () => {
    const search = withPopUp("?sort=wins", { playerId: 7, season: 2025 });
    expect(search).toBe("?sort=wins&player=7&player_season=2025");
    expect(readPopUp(search)).toEqual({ playerId: 7, season: 2025 });
    expect(withoutPopUp(search)).toBe("?sort=wins");
    expect(withoutPopUp("?player=7&player_season=2025")).toBe("");
  });

  it("ignores a half or broken address", () => {
    for (const search of ["", "?player=7", "?player=x&player_season=2025", "?player=7&player_season=20256"]) {
      expect(readPopUp(search)).toBeNull();
    }
  });

  it("only takes over links to one season of a player", () => {
    expect(popUpFromLink("/fantasy_football/players/7", "?season=2025")).toEqual({ playerId: 7, season: 2025 });
    expect(popUpFromLink("/fantasy_football/players/7", "")).toBeNull();
    expect(popUpFromLink("/fantasy_football/players", "?season=2025")).toBeNull();
    expect(popUpFromLink("/fantasy_football/manager/7", "?season=2025")).toBeNull();
  });
});
