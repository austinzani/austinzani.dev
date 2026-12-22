import { describe, expect, it } from "vitest";
import { benchText, scoringChanges, scoringSections, startersText } from "./season-rules";

const rules = (values: Record<string, number>) =>
  Object.entries(values).map(([stat, points]) => ({ stat, points }));
const sections = (values: Record<string, number>, hasKicker = true) =>
  Object.fromEntries(
    scoringSections(rules(values), hasKicker).map(({ title, items }) => [
      title,
      items.map(({ label, value }) => `${label}: ${value}`),
    ])
  );

describe("lineup", () => {
  it("counts repeated spots and keeps bench and reserve apart", () => {
    const slots = ["QB", "RB", "RB", "RB/WR", "WR", "TE", "FLEX", "FLEX", "K", "DST", "BN", "BN", "IR"];
    expect(startersText(slots)).toBe("QB, 2 RB, RB/WR, WR, TE, 2 FLEX, K, D/ST");
    expect(benchText(slots)).toBe("2, plus 1 injured reserve");
    expect(benchText(["QB", "BN", "BN", "BN"])).toBe("3");
  });
});

describe("scoringSections", () => {
  it("writes yards as a rate and joins stats that pay the same", () => {
    expect(sections({ pass_yd: 0.04, pass_int: -2, rush_yd: 0.1, rec_yd: 0.1, kr_yd: 0.04, pr_yd: 0.04 })).toEqual({
      Passing: ["Yards: 1 per 25", "Interception: -2"],
      "Rushing and receiving": ["Yards: 1 per 10"],
      Returns: ["Kick and punt return yards: 1 per 25"],
    });
  });

  it("splits stats that pay differently", () => {
    expect(sections({ rush_td: 6, rec_td: 4 })).toEqual({
      "Rushing and receiving": ["Rushing touchdown: 6", "Receiving touchdown: 4"],
    });
  });

  it("says when only full steps of yards scored", () => {
    expect(sections({ pass_yd_per_25: 1 })).toEqual({ Passing: ["Yards: 1 per full 25"] });
  });

  it("shows field goals by distance or by yard, and hides kicking without a kicker", () => {
    expect(sections({ fgm_0_39: 3, fgm_40_49: 4, fgm_50p: 5 })).toEqual({
      Kicking: ["Field goal under 40 yards: 3", "Field goal, 40-49 yards: 4", "Field goal, 50+ yards: 5"],
    });
    expect(sections({ fgm_yds: 0.1 })).toEqual({ Kicking: ["Field goal: 1 per 10 yards"] });
    expect(sections({ fgm_yds: 0.1, xpm: 1 }, false)).toEqual({});
  });

  it("orders brackets by size", () => {
    expect(sections({ yds_allow_550p: -7, yds_allow_0_99: 5, yds_allow_100_199: 3, pts_allow_35p: -4, pts_allow_1_6: 4, pts_allow_0: 10 })).toEqual({
      Defense: [
        "Shutout: 10",
        "1-6 points allowed: 4",
        "35+ points allowed: -4",
        "Under 100 yards allowed: 5",
        "100-199 yards allowed: 3",
        "550+ yards allowed: -7",
      ],
    });
  });

  it("still lists a rule it has no wording for", () => {
    expect(sections({ bonus_rec_te: 0.5 })).toEqual({ Other: ["Bonus rec te: 0.5"] });
  });
});

describe("scoringChanges", () => {
  const changes = (before: Record<string, number>, after: Record<string, number>) =>
    scoringChanges(2025, rules(after), 2024, rules(before));

  it("describes new, changed and rate rules", () => {
    expect(
      changes(
        { pts_allow_0: 5, kr_yd: 0.1, pr_yd: 0.1, sack: 1 },
        { pts_allow_0: 10, kr_yd: 0.04, pr_yd: 0.04, sack: 1, def_4_and_stop: 2 }
      )
    ).toBe(
      "New in 2025: 4th-down stops score 2, a shutout is worth 10 instead of 5, and return yards dropped to 1 point per 25."
    );
  });

  it("names only the stat that changed", () => {
    expect(changes({ kr_yd: 0.1, pr_yd: 0.1 }, { kr_yd: 0.04, pr_yd: 0.1 })).toBe(
      "New in 2025: kick return yards dropped to 1 point per 25."
    );
  });

  it("keeps a switch in how something is scored to one line", () => {
    expect(
      changes({ fgm_0_39: 3, fgm_40_49: 4, fgm_50p: 5, pts_allow_14_17: 1 }, { fgm_yds: 0.1, pts_allow_14_20: 1 })
    ).toBe(
      "New in 2025: field goals score 1 point per 10 yards instead of 3, 4, or 5 by distance, and the points allowed brackets changed."
    );
    expect(changes({ pass_yd_per_25: 1, rush_yd_per_10: 1 }, { pass_yd: 0.04, rush_yd: 0.1 })).toBe(
      "New in 2025: yards score fractions of a point, not only full points."
    );
  });

  it("says penalties cost points, and which rules went away", () => {
    expect(changes({ fum_rec_td: 6 }, { xpmiss: -1 })).toBe(
      "New in 2025: missed extra points cost 1, and fumble recovery touchdowns no longer score."
    );
  });

  it("says when nothing changed, and nothing when a year has no saved rules", () => {
    expect(changes({ sack: 1 }, { sack: 1 })).toBe("No scoring changes from 2024.");
    expect(changes({}, { sack: 1 })).toBeNull();
  });
});
