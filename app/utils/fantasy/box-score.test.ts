import { describe, expect, it } from "vitest";
import { lineupNotes, optionPlayerIds, pairLineups, readLineup, statLine, type BoxRow } from "./box-score";

const slots = ["QB", "RB", "RB", "WR", "WR", "TE", "FLEX", "DST", "K", "BN", "BN", "IR"];
let nextId = 1;
const row = (position: string, points: number, values: Partial<Record<keyof BoxRow, unknown>> = {}) =>
  ({
    manager_id_out: 1,
    player_id: nextId++,
    player_name: `${position} ${points}`,
    position,
    slot: null,
    is_starter: true,
    points,
    headshot_path: null,
    certainty: "confirmed",
    options: null,
    nfl_team: null,
    season_points: 100,
    finish: 5,
    stats: null,
    ...values,
  }) as BoxRow;
const unknown = (position: string, options: [number, string][] | null) =>
  row(position, 0, {
    player_id: null,
    player_name: null,
    points: null,
    certainty: "unknown",
    options: options?.map(([player_id, name]) => ({ player_id, name, points: 3 })) ?? null,
  });
const show = (rows: BoxRow[], positions = new Map<number, string>()) =>
  readLineup(rows, 1, slots, positions).spots.map(({ slot, starter }) => [
    slot,
    starter?.kind === "player" ? starter.player.name : starter?.possibleNames ?? null,
  ]);

const known = () => [row("K", 5), row("RB", 9), row("QB", 20), row("RB", 2), row("TE", 4), row("WR", 8), row("RB", 12), row("WR", 1), row("DST", 7)];

describe("readLineup", () => {
  it("puts the extra player in the flex spot when slots weren't saved", () => {
    expect(show(known())).toEqual([
      ["QB", "QB 20"], ["RB", "RB 12"], ["RB", "RB 9"], ["WR", "WR 8"], ["WR", "WR 1"],
      ["TE", "TE 4"], ["FLEX", "RB 2"], ["K", "K 5"], ["DST", "DST 7"],
    ]);
  });

  it("puts a receiver with carries at RB when there are too few RBs", () => {
    const rows = [
      ...["K", "QB", "TE", "DST", "RB"].map((position) => row(position, 5)),
      row("WR", 18), row("WR", 14), row("WR", 4), row("WR", 9, { stats: { rush_att: 7 } }),
    ];
    const spots = show(rows);
    expect(spots).toHaveLength(9);
    expect(spots.filter(([slot]) => slot === "RB")).toEqual([["RB", "WR 9"], ["RB", "RB 5"]]);
    expect(spots.find(([slot]) => slot === "FLEX")).toEqual(["FLEX", "WR 4"]);
  });

  it("uses saved slots and leaves an empty spot empty", () => {
    const rows = [row("WR", 3, { slot: "FLEX" }), row("QB", 11, { slot: "QB" }), row("RB", 6, { slot: "BN", is_starter: false })];
    const lineup = readLineup(rows, 1, slots, new Map());
    expect(lineup.spots.filter((spot) => spot.starter).map((spot) => spot.slot)).toEqual(["QB", "FLEX"]);
    expect(lineup.spots).toHaveLength(9);
    expect(lineup.bench.map((player) => player.name)).toEqual(["RB 6"]);
  });

  it("has no spots when nobody was started", () => {
    expect(readLineup([row("QB", 9, { is_starter: false })], 1, slots, new Map()).spots).toEqual([]);
  });

  it("keeps nine unknown starters with no names", () => {
    const rows = ["DST", "K", "QB", "RB", "RB", "RB/TE", "TE/WR", "WR", "WR"].map((position) => unknown(position, null));
    const spots = show(rows);
    expect(spots).toHaveLength(9);
    expect(spots.every(([, names]) => Array.isArray(names) && names.length === 0)).toBe(true);
  });

  it("gives swapped lists of possible names back to the right position", () => {
    const rows = [unknown("RB", [[1001, "Kicker"]]), unknown("K", [[1002, "Runner"], [1003, "Other runner"]])];
    expect(optionPlayerIds(rows)).toEqual([1001, 1002, 1003]);
    const positions = new Map([[1001, "K"], [1002, "RB"], [1003, "RB"]]);
    const spots = show(rows, positions).filter(([, names]) => names);
    expect(spots).toEqual([["RB", ["Runner", "Other runner"]], ["K", ["Kicker"]]]);
  });

  it("shares lists out across all the unknown spots, so none is lost", () => {
    const people: [number, string][] = [[1, "Back A"], [2, "Back B"], [3, "End"], [4, "Wide"]];
    const positions = new Map([[1, "RB"], [2, "RB"], [3, "TE"], [4, "WR"]]);
    const read = (rows: BoxRow[]) => show([...["QB", "K", "DST", "RB", "WR", "WR"].map((position) => row(position, 5)), ...rows], positions)
      .filter(([, names]) => Array.isArray(names));
    // 2014 Week 9: the lists for RB/TE and TE/WR were the wrong way around.
    expect(read([unknown("RB", [people[0]]), unknown("RB/TE", [people[2]]), unknown("TE/WR", [people[1]])])).toEqual([
      ["RB", ["Back A"]], ["TE", ["End"]], ["FLEX", ["Back B"]],
    ]);
    // A back in the TE/WR list still fits the flex spot.
    expect(read([row("RB", 4), unknown("RB/TE", [people[2]]), unknown("TE/WR", [people[1], people[3]])])).toEqual([
      ["TE", ["End"]], ["FLEX", ["Back B", "Wide"]],
    ]);
  });

  it("never lists more than three names, or one at the wrong position", () => {
    const options: [number, string][] = [[1, "A"], [2, "B"], [3, "C"], [4, "D"], [5, "E"]];
    const positions = new Map([[1, "QB"], [2, "TE"], [3, "TE"], [4, "TE"], [5, "TE"]]);
    expect(show([unknown("TE", options)], positions).find(([slot]) => slot === "TE")).toEqual(["TE", ["B", "C", "D"]]);
  });
});

describe("pairLineups", () => {
  it("marks the higher score, and nobody when a starter is unknown", () => {
    const home = readLineup(known(), 1, slots, new Map());
    const away = readLineup(
      [row("QB", 25), unknown("RB", null), row("TE", 4)].map((entry) => ({ ...entry, manager_id_out: 2 })),
      2, slots, new Map()
    );
    const pairs = pairLineups(home, away);
    expect(pairs.map((pair) => pair.winner)).toEqual(["away", null, "home", "home", "home", null, "home", "home", "home"]);
  });
});

describe("statLine", () => {
  it("shows what the player did", () => {
    expect(statLine({ pass_att: 29, pass_yd: 197, pass_td: 1, pass_int: 2, rush_att: 3, rush_yd: 2 })).toBe(
      "197 pass yd, 1 TD, 2 INT; 3 car, 2 yd"
    );
    expect(statLine({ rec: 5, rec_yd: 33, rec_td: 1 })).toBe("5 rec, 33 yd, 1 TD");
    expect(statLine({ xpm: 2 })).toBe("");
    expect(statLine(null)).toBe("");
  });
});

describe("lineupNotes", () => {
  const team = (name: string, rows: BoxRow[]) => ({ name, lineup: readLineup(rows, 1, slots, new Map()) });
  const short = () => [
    ...["K", "QB", "TE", "DST", "RB"].map((position) => row(position, 5)),
    row("WR", 18), row("WR", 14), row("WR", 4), row("WR", 3, { stats: { rush_att: 7 } }),
  ];
  const unknownFlex = () => [...known().filter((entry) => entry.points !== 2), unknown("RB/TE/WR", null)];

  it("says nothing about spots that were saved", () => {
    expect(lineupNotes([team("Ann", known())], true)).toEqual([]);
  });

  it("only mentions the flex spot where it holds the lowest scorer", () => {
    expect(lineupNotes([team("Ann", known()), team("Ben", known())], false)[1]).toMatch(/^The FLEX spot/);
    expect(lineupNotes([team("Ann", unknownFlex()), team("Ben", known())], false)[1]).toMatch(/^Ben's FLEX spot/);
    expect(lineupNotes([team("Ann", unknownFlex())], false).join(" ")).not.toMatch(/FLEX/);
  });

  it("admits when a receiver's spot is a guess", () => {
    const { lineup } = team("Ann", short());
    const guesses = lineup.spots.filter(({ starter }) => starter?.kind === "player" && starter.isSpotGuess);
    expect(guesses.map(({ slot }) => slot)).toEqual(["RB"]);
    const text = lineupNotes([{ name: "Ann", lineup }], false).join(" ");
    expect(text).toMatch(/most are placed by position. One of Ann's receivers/);
    expect(text).not.toMatch(/FLEX/);
  });

  it("explains inferred and unknown starters only when there are some", () => {
    expect(lineupNotes([team("Ann", [row("QB", 1, { certainty: "less_certain" })])], true)).toHaveLength(1);
    expect(lineupNotes([team("Ann", [unknown("QB", null)])], true)[0]).toMatch(/unknown/);
  });
});
