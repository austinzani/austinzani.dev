import { describe, expect, it } from "vitest";
import { nflMatcher } from "./players.mjs";
import { PlayerStore } from "./player-store.mjs";

const person = (name, position, birth_date, gsis_id, espn_id = null) => ({ name, position, birth_date, gsis_id, espn_id });
const nfl = [
  person("Tyler Conklin", "TE", "1995-07-30", "00-1", 11), person("Ryan Izzo", "TE", "1995-12-21", "00-2", 12),
  person("Mitchell Tinsley", "WR", "1999-09-15", "00-3"), person("Bhayshul Tuten", "RB", "2002-02-14", "00-4"),
  person("Mike Williams", "WR", "1994-10-04", "00-5"), person("Mike Williams", "WR", "1987-05-18", "00-6"),
  person("Robbie Chosen", "WR", "1993-05-09", "00-7", 77),
];
const match = nflMatcher(nfl);

describe("nflMatcher", () => {
  it("ignores an ID that belongs to someone else", () => {
    expect(match(person("Tyler Conklin", "TE", "1995-07-30", "00-2", 12))).toMatchObject({ nfl: { gsis_id: "00-1" }, method: "name and birthdate" });
  });
  it("handles nicknames and birthdate typos", () => {
    expect(match(person("Mitch Tinsley", "WR", "1999-09-15", null)).nfl.gsis_id).toBe("00-3");
    expect(match(person("Bhayshul Tuten", "RB", "2003-02-14", null)).nfl.gsis_id).toBe("00-4");
  });
  it("won't guess between two players with one name", () => {
    expect(match(person("Mike Williams", "WR", null, null)).nfl).toBeNull();
  });
  it("knows a player who changed his name", () => {
    expect(match(person("Robby Anderson", "WR", null, null, 77)).nfl.gsis_id).toBe("00-7");
  });
});

it("gives one row to a player seen on ESPN and then Sleeper", () => {
  const sleeper = new Map([["501", { sleeper_id: "501", ...person("Bhayshul Tuten", "RB", "2003-02-14", null) }]]);
  const store = new PlayerStore([], nfl, sleeper);
  const espn = store.fromEspn({ espn_id: 900, gsis_id: "00-4", name: "Bhayshul Tuten", position: "RB" });
  expect(store.fromSleeper("501")).toBe(espn);
  expect(espn).toMatchObject({ espn_id: 900, sleeper_id: "501", gsis_id: "00-4" });
  expect(store.rows).toHaveLength(1);
});
