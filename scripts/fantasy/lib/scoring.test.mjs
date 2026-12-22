import { describe, expect, it } from "vitest";
import { rulesFromSleeper, scoreStats, statsFromSleeper } from "./scoring.mjs";

describe("scoreStats", () => {
  it("rounds yardage down under the 2011-14 rules", () => {
    expect(scoreStats({ pass_yd: 274, rush_yd: 19 }, { pass_yd_per_25: 1, rush_yd_per_10: 1 })).toBe(11);
    expect(scoreStats({ rush_yd: -4 }, { rush_yd_per_10: 1 })).toBe(0);
  });
  it("puts points and yards allowed in one band", () => {
    const rules = { pts_allow_0: 10, pts_allow_1_6: 4, pts_allow_35p: -4, yds_allow_0_99: 5, yds_allow_100_199: 3 };
    expect(scoreStats({ pts_allow: 0, yds_allow: 99 }, rules)).toBe(15);
    expect(scoreStats({ pts_allow: 6, yds_allow: 100 }, rules)).toBe(7);
    expect(scoreStats({ pts_allow: 51 }, rules)).toBe(-4);
    expect(scoreStats({ yds_allow: -7 }, rules)).toBe(5);
  });
  it("gives no shutout to a player who isn't a defense", () => {
    expect(scoreStats({ rec: 3 }, { rec: 1, pts_allow_0: 10 })).toBe(3);
  });
  it("adds decimals without drift", () => {
    expect(scoreStats({ pass_yd: 357, pass_td: 2, rush_yd: 18 }, { pass_yd: 0.04, pass_td: 4, rush_yd: 0.1 })).toBe(24.08);
  });
});

describe("rulesFromSleeper", () => {
  it("keeps paid rules, rounds float noise and renames defense stats", () => {
    expect(rulesFromSleeper({ fgm_yds: 0.10000000149011612, int: 2, rec: 1, bonus_rec_te: 0, yds_allow_0_100: 5 }))
      .toEqual({ fgm_yds: 0.1, def_int: 2, rec: 1, yds_allow_0_99: 5 });
  });
  it("stops when the league starts paying for something we don't store", () => {
    expect(() => rulesFromSleeper({ bonus_pass_yd_300: 3 })).toThrow(/bonus_pass_yd_300/);
  });
  it("stops if team and player special teams ever pay differently", () => {
    expect(() => rulesFromSleeper({ st_td: 6, def_st_td: 4 })).toThrow(/pay differently/);
  });
});

describe("statsFromSleeper", () => {
  it("keeps a shutout as zero but drops other zeroes", () => {
    expect(statsFromSleeper({ pts_allow: 0, sack: 0, int: 1 })).toEqual({ def_int: 1, pts_allow: 0 });
  });
  it("knows a shutout from the flag Sleeper sends in place of the points", () => {
    expect(statsFromSleeper({ pts_allow_0: 1, yds_allow: 95 })).toEqual({ pts_allow: 0, yds_allow: 95 });
  });
});
