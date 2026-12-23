import { describe, expect, it } from "vitest";
import { playerHistory, type HistoryMove, type HistoryWeek } from "./player-history";

const names: Record<number, string> = { 1: "Aaron", 2: "Elias", 3: "Alex" };
const move = (values: Partial<HistoryMove>): HistoryMove => ({
  week: null, occurred_at: null, type: "free_agent", from_manager_id: null, to_manager_id: null, draft_round: null, draft_pick: null,
  bid: null, also_moved: null, ...values,
});
/** "1s" is started for manager 1, "1b" benched, "-" on nobody's team. */
const season = (weeks: string, points: number[] = []): HistoryWeek[] =>
  weeks.split(" ").map((code, index) => ({
    week: index + 1,
    points: points[index] ?? 10,
    managerId: code === "-" ? null : Number(code[0]),
    isStarter: code.endsWith("s"),
    isInferred: false,
  }));
type Input = Parameters<typeof playerHistory>[0];
const read = (values: Partial<Input>) => {
  const weeks = values.weeks ?? [];
  return playerHistory({
    year: 2024, weeks, moves: [], rostersKnown: true, lastWeek: weeks.length, final: null, position: "RB", name: (id) => names[id], ...values,
  }).map(({ when, title, detail }) => [when, title, detail]);
};
const drafted = (to_manager_id: number) => move({ type: "draft", to_manager_id, draft_round: 9, draft_pick: 100 });
const item = (player_name: string | null, from_manager_id: number | null, to_manager_id: number | null, faab: number | null = null) => ({
  player_name, from_manager_id, to_manager_id, faab,
});

describe("playerHistory", () => {
  it("tells a season from the draft to the final", () => {
    expect(
      read({
        weeks: season("1b 1b 1b 1s 1s 1s 1s 1s 1s 1b 1b 1b 1b - 1s 1b 1s", [14.2, 1.7, 10.1, 7.7, 27, 5.8, 4.2, 2.5, 5.1, 3, 4.3, 0, 2, 3.2, 15.6, 8.5, 22.5]),
        moves: [
          move({ type: "draft", to_manager_id: 1, draft_round: 9, draft_pick: 118 }),
          move({ type: "waiver", week: 13, from_manager_id: 1, bid: 37, also_moved: [item("J.K. Dobbins", null, 1)] }),
          move({ week: 15, to_manager_id: 1, also_moved: [item("Adonai Mitchell", 1, null)] }),
        ],
        final: { week: 17, winnerId: 1, loserId: 3, margin: 7.3 },
      })
    ).toEqual([
      ["Draft", "Aaron takes him in round 9", "Pick 118"],
      ["Weeks 4-9", "Starts six straight", "52.3 points, 27.0 of them in Week 5"],
      ["Week 13", "Aaron drops him", "Made room for J.K. Dobbins, a $37 claim"],
      ["Week 14", "On nobody's roster", null],
      ["Week 15", "Aaron picks him back up", "Started right away and scored 15.6"],
      ["Week 17", "22.5 points in the final", "Aaron beat Alex by 7.30"],
    ]);
  });

  it("says what a trade was for, and who each run of starts was for", () => {
    expect(
      read({
        weeks: season("2s 2s 1s 1s"),
        moves: [
          drafted(2),
          move({
            type: "trade", week: 3, from_manager_id: 2, to_manager_id: 1,
            also_moved: [item("Ann Receiver", 1, 2), item(null, 1, 2, 5), item("Bo Kicker", 2, 1)],
          }),
        ],
      }).slice(1)
    ).toEqual([
      ["Weeks 1-2", "Starts two straight for Elias", "20.0 points"],
      ["Week 3", "Elias trades him to Aaron", "With Bo Kicker, for Ann Receiver and $5"],
      ["Weeks 3-4", "Starts two straight for Aaron", "20.0 points"],
    ]);
  });

  it("puts a gap between a drop and a claim in the same week", () => {
    expect(
      read({
        weeks: season("1b - 2b"),
        moves: [drafted(1), move({ week: 2, from_manager_id: 1 }), move({ type: "waiver", week: 2, to_manager_id: 2, bid: 12 })],
      }).map(([when, title]) => [when, title])
    ).toEqual([
      ["Draft", "Aaron takes him in round 9"],
      ["Week 1", "Never starts for Aaron"],
      ["Week 2", "Aaron drops him"],
      ["Week 2", "On nobody's roster"],
      ["Week 2", "Elias picks him up"],
      ["Week 3", "Never starts for Elias"],
    ]);
  });

  it("gives single starts one line, unless the pickup already told it", () => {
    expect(read({ weeks: season("1s 1b 1s"), moves: [drafted(1)] }).slice(1)).toEqual([["Weeks 1, 3", "Starts two times for Aaron", "20.0 points"]]);
    expect(read({ weeks: season("- 1s"), moves: [move({ week: 2, to_manager_id: 1 })] }).slice(1)).toEqual([
      ["Week 2", "Aaron picks him up", "Started right away and scored 10.0"],
    ]);
  });

  it("doesn't say started right away when that start came before the pickup", () => {
    const lines = read({
      weeks: season("1s 1b"),
      moves: [move({ week: 1, from_manager_id: 1 }), move({ week: 1, to_manager_id: 1 })],
    });
    expect(lines.find(([, title]) => title === "Aaron picks him back up")?.[2]).toBeNull();
  });

  it("counts a benched week after a drop and pickup in the same week", () => {
    const lines = read({
      weeks: season("1s 1b 1b 1s"),
      moves: [move({ week: 1, to_manager_id: 1 }), move({ week: 3, from_manager_id: 1 }), move({ week: 3, to_manager_id: 1 })],
    });
    expect(lines).toEqual([
      ["Week 1", "Aaron picks him up", "Started right away and scored 10.0"],
      ["Weeks 1, 4", "Starts two times for Aaron", "20.0 points"],
      ["Week 3", "Aaron drops him", null],
      ["Week 3", "Aaron picks him back up", null],
    ]);
  });

  it("says a player is back on a roster when no move says how", () => {
    const lines = read({
      weeks: season("1b 1b 1s 1s"),
      moves: [drafted(1), move({ week: 1, occurred_at: "2024-08-20T17:15:00+00:00", from_manager_id: 1 })],
    });
    expect(lines).toEqual([
      ["Draft", "Aaron takes him in round 9", "Pick 100"],
      ["Week 1", "Aaron drops him", null],
      ["Week 1", "Back on Aaron's roster", null],
      ["Weeks 3-4", "Starts two straight", "20.0 points"],
    ]);
    const trade = move({ type: "trade", week: 2, occurred_at: "2024-09-25T06:12:00+00:00", from_manager_id: 1, to_manager_id: 2 });
    const titles = read({ weeks: season("1s 1s 1b 2s"), moves: [drafted(1), trade] }).map(([, title]) => title);
    expect(titles.join()).not.toMatch(/roster/);
  });

  it("doesn't say nobody had a player who was dropped after that week's games", () => {
    const titles = (occurred_at: string) =>
      read({ weeks: season("1b - -"), moves: [drafted(1), move({ week: 2, occurred_at, from_manager_id: 1 })] }).slice(-1)[0];
    // Week 2 of 2024 was September 12 to 16.
    expect(titles("2024-09-18T07:05:00+00:00")).toEqual(["Week 3", "On nobody's roster", null]);
    expect(titles("2024-09-13T12:00:00+00:00")).toEqual(["Weeks 2-3", "On nobody's roster", null]);
  });

  it("doesn't pick between two pickups in the same week", () => {
    const lines = read({
      weeks: season("- 1s"),
      moves: [move({ week: 1, to_manager_id: 1 }), move({ week: 1, from_manager_id: 1 }), move({ week: 1, type: "waiver", to_manager_id: 1, bid: 8 })],
    });
    expect(lines.map(([, , detail]) => detail).join()).not.toMatch(/right away/);
    expect(lines).toContainEqual(["Week 2", "Starts once for Aaron", "10.0 points"]);
  });

  it("doesn't say nobody had a player who was added and dropped between games", () => {
    const lines = read({
      weeks: season("- - - -"),
      moves: [move({ week: 2, to_manager_id: 1 }), move({ week: 3, from_manager_id: 1, type: "waiver", bid: 8, also_moved: [item("Bo Kicker", null, 1)] })],
    });
    expect(lines).toEqual([
      ["Week 1", "On nobody's roster", null],
      ["Week 2", "Aaron picks him up", null],
      ["Week 3", "Aaron drops him", "Made room for Bo Kicker, an $8 claim"],
      ["Week 4", "On nobody's roster", null],
    ]);
  });

  it("claims nothing about teams or benches before full rosters were saved", () => {
    const weeks = season("1s 1s - 2s");
    expect(read({ weeks, rostersKnown: false })).toEqual([
      ["Weeks 1-2", "Starts two straight for Aaron", "20.0 points"],
      ["Week 4", "Starts once for Elias", "10.0 points"],
    ]);
  });

  it("marks starts that were worked out", () => {
    const weeks = season("1s 1s").map((week) => ({ ...week, isInferred: week.week === 2 }));
    expect(read({ weeks, moves: [drafted(1)] })[1][2]).toBe("20.0 points, 1 start inferred");
  });

  it("covers a season on nobody's roster, and a defense", () => {
    expect(read({ weeks: [], lastWeek: 17 })).toEqual([["Weeks 1-17", "On nobody's roster", null]]);
    expect(
      read({ weeks: [], lastWeek: 0, position: "DST", moves: [move({ type: "draft", to_manager_id: 1, draft_round: 15, draft_pick: 200 })] })
    ).toEqual([["Draft", "Aaron takes them in round 15", "Pick 200"]]);
  });
});
