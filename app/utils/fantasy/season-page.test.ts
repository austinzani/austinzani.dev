import { describe, expect, it } from "vitest";
import {
  playoffPicture,
  playoffsNotice,
  seasonEyebrow,
  seasonFacts,
  seasonSubtitle,
  sortTeams,
  summarizeSeason,
  teamValue,
  type ManagerGame,
  type SeasonDetail,
  type SeasonInfo,
  type TeamOutcome,
} from "./season-page";

const people = ["", "Ann", "Ben", "Cam", "Dee", "Eve"];
const names = { fullName: (id: number) => `${people[id]} Smith`, shortName: (id: number) => people[id] };

const season = (values: Partial<SeasonInfo> = {}): SeasonInfo => ({
  year: 2026,
  status: "regular_season",
  champ: null,
  toilet_bowl_loser: null,
  divisions: 1,
  regular_season_weeks: 4,
  playoff_team_count: 3,
  total_weeks: 6,
  ...values,
});

const detail = (id: number, wins: number, points: number, values: Partial<SeasonDetail> = {}): SeasonDetail => ({
  manager_id: id,
  manager_name: `${people[id].toLowerCase()} smith`,
  team_name: `Team ${id} `,
  logo_path: null as unknown as string,
  playoff_seed: id,
  total_games: 3,
  total_wins: wins,
  total_ties: 0,
  total_points_for: points,
  total_points_against: 300,
  high_point_weeks: 0,
  low_point_weeks: 0,
  ...values,
});

const outcome = (id: number, values: Partial<TeamOutcome> = {}): TeamOutcome => ({
  manager_id: id,
  made_playoffs: id <= 3,
  playoff_result: null,
  place: null,
  is_toilet_bowl_loser: false,
  pickups: 10 - id,
  ...values,
});

const game = (week: number, winner: number, loser: number, score: [number, number], values: Partial<ManagerGame> = {}): ManagerGame[] => {
  const shared = { week, tied: false, is_regular_season: true, is_playoff_game: false, is_bye_week: false, ...values };
  return [
    { ...shared, manager_id: winner, opponent_id: loser, points_for: score[0], points_against: score[1], won: !shared.tied },
    { ...shared, manager_id: loser, opponent_id: winner, points_for: score[1], points_against: score[0], won: false },
  ];
};

const details = [
  detail(4, 1, 390.5, { high_point_weeks: 1 }),
  detail(1, 3, 340, { high_point_weeks: 1 }),
  detail(3, 1, 310),
  detail(2, 2, 350, { high_point_weeks: 1 }),
];
const outcomes = [1, 2, 3, 4].map((id) => outcome(id));
const threeWeeks = [
  ...game(2, 1, 3, [110, 90]),
  ...game(1, 1, 2, [120, 100]),
  ...game(3, 4, 3, [150.5, 100]),
  ...game(3, 1, 2, [110, 110], { tied: true }),
];
const playoffGame = { is_regular_season: false, is_playoff_game: true };

describe("a season in progress", () => {
  const info = season();
  const summary = summarizeSeason(info, details, outcomes, threeWeeks);

  it("ranks by record, then points, and keeps each week's result in order", () => {
    expect(summary.teams.map((team) => team.managerId)).toEqual([1, 2, 4, 3]);
    expect(summary.teams[0]).toMatchObject({ rank: 1, teamName: "Team 1", pickups: 9, outcome: null });
    expect(summary.teams[0].results).toEqual([
      { week: 1, result: "W" },
      { week: 2, result: "W" },
      { week: 3, result: "T" },
    ]);
  });

  it("leads with first place and most high weeks", () => {
    expect(seasonFacts(info, summary, names)).toEqual([
      { label: "First place", value: "Ann Smith", detail: "3-0 through Week 3", highlight: true },
      { label: "Most points", value: "Dee Smith", detail: "390.50 so far" },
      { label: "Best week", value: "Dee, 150.50", detail: "Week 3 against Cam" },
      { label: "Most high weeks", value: "Ann, Ben, and Dee", detail: "Top score in 1 of 3 weeks each" },
    ]);
  });

  it("says how far along it is", () => {
    expect(seasonEyebrow(info, summary)).toBe("Season · Week 3 of 6");
    expect(seasonSubtitle(info, summary, names)).toBe("One regular season week left.");
  });

  it("gives the last playoff spot to the top scorer left, not the next best record", () => {
    const five = summarizeSeason(info, [...details, detail(5, 0, 400)], outcomes, threeWeeks);
    expect(playoffPicture(info, five)).toEqual({ spotsByRecord: 2, lastSpotManagerId: 5 });
  });

  it("doesn't predict seeds in a season with divisions", () => {
    expect(playoffPicture(season({ divisions: 2 }), summary)).toBeNull();
    expect(playoffsNotice(season({ divisions: 2 }), summary, names)).toBe("They begin in Week 5 and three teams get in.");
  });

  it("names who would get the byes", () => {
    expect(playoffsNotice(info, summary, names)).toBe(
      "They begin in Week 5 and three teams get in. If the season ended today, Ann would have the bye."
    );
    expect(playoffsNotice(season({ playoff_team_count: 6 }), summary, names)).toContain("Ann and Ben would have byes.");
  });
});

describe("before the first game", () => {
  it("lists teams by name with no facts", () => {
    const info = season({ status: "upcoming" });
    const summary = summarizeSeason(info, details.map((row) => ({ ...row, total_games: 0, total_wins: 0 })), outcomes, []);
    expect(summary).toMatchObject({ stage: "upcoming", lastWeek: 0, bestWeeks: [], final: null });
    expect(summary.teams.map((team) => team.managerId)).toEqual([1, 2, 3, 4]);
    expect(seasonFacts(info, summary, names)).toBeNull();
    expect(seasonSubtitle(info, summary, names)).toBe("The season hasn't started yet.");
    expect(seasonEyebrow(info, summary)).toBe("Season");
  });

  it("treats a season that has started but has no scores the same way", () => {
    expect(summarizeSeason(season(), details, outcomes, []).stage).toBe("upcoming");
  });
});

describe("the playoffs", () => {
  const info = season({ status: "playoffs" });

  it("waits for the first playoff scores", () => {
    const summary = summarizeSeason(info, details, outcomes, [...threeWeeks, ...game(4, 1, 2, [100, 90])]);
    expect(summary.stage).toBe("seeded");
    expect(seasonSubtitle(info, summary, names)).toBe("The playoffs start in Week 5.");
    expect(playoffsNotice(info, summary, names)).toBe("They begin in Week 5 and three teams get in. Ann has the bye.");
  });

  it("says who is left and still has no champion", () => {
    const summary = summarizeSeason(
      info,
      details,
      [
        outcome(1, { playoff_result: "still_playing" }),
        outcome(2, { playoff_result: "still_playing" }),
        outcome(3, { playoff_result: "lost_semifinal" }),
        outcome(4, { playoff_result: "missed_playoffs" }),
      ],
      [...threeWeeks, ...game(5, 2, 3, [130, 100], playoffGame)]
    );
    expect(summary.stage).toBe("playoffs");
    expect(summary.teams.map((team) => team.outcome)).toEqual([
      "Still in the playoffs",
      "Still in the playoffs",
      null,
      "Out in the semifinals",
    ]);
    expect(seasonSubtitle(info, summary, names)).toBe("Two teams are still playing for the title.");
    const facts = seasonFacts(info, summary, names);
    expect(facts?.map((fact) => fact.label)).toEqual(["First place", "Most points", "Best week", "Most high weeks"]);
    expect(facts?.[0].detail).toBe("3-0 in the regular season");
    expect(playoffPicture(info, summary)).toBeNull();
  });
});

describe("a finished season", () => {
  const info = season({ year: 2025, status: "complete", champ: 2, toilet_bowl_loser: 4 });
  const done = [
    outcome(1, { place: 2 }),
    outcome(2, { place: 1 }),
    outcome(3, { place: 3 }),
    outcome(4, { is_toilet_bowl_loser: true }),
  ];
  const games = [...threeWeeks, ...game(6, 2, 1, [131.18, 123.88], playoffGame)];

  it("names the champion, the final and the Toilet Bowl loser", () => {
    const summary = summarizeSeason(info, details, done, games);
    expect(summary.teams.map((team) => team.outcome)).toEqual(["Runner-up", "Champion", "Toilet Bowl loser", "3rd"]);
    expect(seasonSubtitle(info, summary, names)).toBe("Ben finished second, then beat Ann in the final.");
    const facts = seasonFacts(info, summary, names);
    expect(facts?.[0]).toMatchObject({ label: "Champion", value: "Ben Smith", detail: "Beat Ann 131.18 to 123.88" });
    expect(facts?.[3]).toMatchObject({ label: "Toilet Bowl loser", value: "Dee Smith", detail: "1-2 in the regular season" });
  });

  it("gives the seed when it wasn't the place by record", () => {
    const seeded = details.map((row) => (row.manager_id === 2 ? { ...row, playoff_seed: 3 } : row));
    const summary = summarizeSeason(info, seeded, done, games);
    expect(seasonSubtitle(info, summary, names)).toBe("Ben got in as the No. 3 seed, then beat Ann in the final.");
  });

  it("falls back to most high weeks when no Toilet Bowl was recorded, in whole points before 2015", () => {
    const old = season({ year: 2012, status: "complete", champ: 2 });
    const facts = seasonFacts(old, summarizeSeason(old, details, done, games), names);
    expect(facts?.[3].label).toBe("Most high weeks");
    expect(facts?.[0].detail).toBe("Beat Ann 131 to 124");
  });
});

describe("sorting", () => {
  const { teams } = summarizeSeason(season(), details, outcomes, threeWeeks);

  it("sorts by the chosen number and breaks ties by record", () => {
    expect(sortTeams(teams, "points-for").map((team) => team.managerId)).toEqual([4, 2, 1, 3]);
    expect(sortTeams(teams, "high-weeks").map((team) => team.managerId)).toEqual([1, 2, 4, 3]);
  });

  it("shows the number it sorts by", () => {
    expect(teamValue(teams[0], "record", 2026)).toBe("3-0");
    expect(teamValue(teams[0], "points-for", 2026)).toBe("340.00");
    expect(teamValue({ ...teams[0], pickups: null }, "pickups", 2026)).toBe("-");
  });
});
