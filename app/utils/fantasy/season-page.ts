import type { Database } from "../../../db_types";
import { formatTeamPoints, listText, numberWord, ordinal, placeWord, sentenceCase } from "./labels";
import { count, winLossRecord } from "./league-home";

type Tables = Database["public"]["Tables"];
type Views = Database["public"]["Views"];
type Functions = Database["public"]["Functions"];

export type SeasonInfo = Pick<
  Tables["season"]["Row"],
  "year" | "status" | "champ" | "toilet_bowl_loser" | "divisions" | "regular_season_weeks" | "playoff_team_count"
> & { total_weeks: number };
export type SeasonDetail = Pick<
  Functions["season_details"]["Returns"][number],
  | "manager_id" | "manager_name" | "team_name" | "logo_path" | "playoff_seed" | "total_games" | "total_wins"
  | "total_ties" | "total_points_for" | "total_points_against" | "high_point_weeks" | "low_point_weeks"
>;
export type TeamOutcome = Pick<
  Views["team_season"]["Row"],
  "manager_id" | "made_playoffs" | "playoff_result" | "place" | "is_toilet_bowl_loser" | "pickups"
>;
export type ManagerGame = Pick<
  Views["manager_game"]["Row"],
  | "week" | "manager_id" | "opponent_id" | "points_for" | "points_against" | "won" | "tied"
  | "is_regular_season" | "is_playoff_game" | "is_bye_week"
>;

/**
 * Where a season is, by the games in it. "seeded" is the gap between the last
 * regular season week and the first playoff scores.
 */
export type SeasonStage = "upcoming" | "regular" | "seeded" | "playoffs" | "complete";
export type WeekResult = { week: number; result: "W" | "L" | "T" };

export type SeasonTeam = {
  managerId: number;
  managerName: string;
  teamName: string;
  logoPath: string | null;
  seed: number | null;
  /** Place by record, the order of the standings. */
  rank: number;
  games: number;
  wins: number;
  ties: number;
  pointsFor: number;
  pointsAgainst: number;
  highWeeks: number;
  lowWeeks: number;
  pickups: number | null;
  results: WeekResult[];
  /** "Champion", "3rd", "Still in the playoffs". Null when there's nothing to say. */
  outcome: string | null;
};

type GameResult = { managerId: number; opponentId: number; week: number; points: number; opponentPoints: number };

export type SeasonSummary = {
  stage: SeasonStage;
  /** The last week with scores. 0 before the first. */
  lastWeek: number;
  teams: SeasonTeam[];
  bestWeeks: GameResult[];
  final: GameResult | null;
};

const byRecord = (a: SeasonTeam, b: SeasonTeam) =>
  b.wins + b.ties / 2 - (a.wins + a.ties / 2) || b.pointsFor - a.pointsFor;

function stageOf(season: SeasonInfo, lastWeek: number): SeasonStage {
  if (season.status === "complete") return "complete";
  if (!lastWeek) return "upcoming";
  if (lastWeek > season.regular_season_weeks) return "playoffs";
  return season.status === "playoffs" ? "seeded" : "regular";
}

function outcomeOf(stage: SeasonStage, team: TeamOutcome | undefined): string | null {
  if (!team || stage === "upcoming" || stage === "regular") return null;
  if (stage === "seeded") return team.made_playoffs ? "In the playoffs" : null;
  if (team.is_toilet_bowl_loser) return "Toilet Bowl loser";
  if (team.place === 1) return "Champion";
  if (team.place === 2) return "Runner-up";
  if (team.place) return ordinal(team.place);
  switch (team.playoff_result) {
    case "still_playing":
      return "Still in the playoffs";
    case "lost_first_round":
      return "Out in the first round";
    case "lost_semifinal":
      return "Out in the semifinals";
    case "lost_final":
      return "Lost the final";
    default:
      return null;
  }
}

/** Everything the season page shows about its teams and games. */
export function summarizeSeason(
  season: SeasonInfo,
  details: readonly SeasonDetail[],
  outcomes: readonly TeamOutcome[],
  managerGames: readonly ManagerGame[]
): SeasonSummary {
  const lastWeek = Math.max(0, ...managerGames.map((game) => game.week ?? 0));
  const stage = stageOf(season, lastWeek);

  const results = new Map<number, WeekResult[]>();
  for (const game of [...managerGames].sort((a, b) => (a.week ?? 0) - (b.week ?? 0))) {
    if (!game.is_regular_season || game.is_bye_week || game.manager_id === null || game.week === null) continue;
    const result = game.won ? "W" : game.tied ? "T" : "L";
    results.set(game.manager_id, [...(results.get(game.manager_id) ?? []), { week: game.week, result }]);
  }

  const teams = details
    .map((row): SeasonTeam => {
      const outcome = outcomes.find((team) => team.manager_id === row.manager_id);
      return {
        managerId: row.manager_id,
        managerName: row.manager_name,
        teamName: row.team_name.trim(),
        logoPath: row.logo_path,
        seed: row.playoff_seed,
        rank: 0,
        games: row.total_games,
        wins: row.total_wins,
        ties: row.total_ties,
        pointsFor: row.total_points_for ?? 0,
        pointsAgainst: row.total_points_against ?? 0,
        highWeeks: row.high_point_weeks,
        lowWeeks: row.low_point_weeks,
        pickups: outcome?.pickups ?? null,
        results: results.get(row.manager_id) ?? [],
        outcome: outcomeOf(stage, outcome),
      };
    })
    .sort((a, b) => (stage === "upcoming" ? a.managerName.localeCompare(b.managerName) : byRecord(a, b)))
    .map((team, index) => ({ ...team, rank: index + 1 }));

  const played = managerGames.flatMap((game) =>
    game.manager_id === null || game.opponent_id === null || game.week === null || game.is_bye_week || !game.points_for
      ? []
      : [{
          managerId: game.manager_id,
          opponentId: game.opponent_id,
          week: game.week,
          points: game.points_for,
          opponentPoints: game.points_against ?? 0,
          isFinal: Boolean(game.is_playoff_game) && game.week === season.total_weeks,
        }]
  );
  const best = Math.max(...played.map((game) => game.points));
  const strip = ({ isFinal, ...game }: (typeof played)[number]): GameResult => game;
  const final =
    stage === "complete" ? played.find((game) => game.isFinal && game.managerId === season.champ) : undefined;

  return {
    stage,
    lastWeek,
    teams,
    bestWeeks: played.filter((game) => game.points === best).map(strip),
    final: final ? strip(final) : null,
  };
}

export const teamSorts = [
  { value: "record", label: "Record" },
  { value: "points-for", label: "Points for" },
  { value: "against", label: "Against" },
  { value: "high-weeks", label: "High weeks" },
  { value: "low-weeks", label: "Low weeks" },
  { value: "pickups", label: "Pickups" },
] as const;
export type TeamSort = (typeof teamSorts)[number]["value"];
/** For useUrlChoice. The first is the default. */
export const teamSortValues = teamSorts.map(({ value }) => value) as [TeamSort, ...TeamSort[]];

const sortNumber: Record<Exclude<TeamSort, "record">, (team: SeasonTeam) => number> = {
  "points-for": (team) => team.pointsFor,
  against: (team) => team.pointsAgainst,
  "high-weeks": (team) => team.highWeeks,
  "low-weeks": (team) => team.lowWeeks,
  pickups: (team) => team.pickups ?? -1,
};

export function sortTeams(teams: readonly SeasonTeam[], sort: TeamSort) {
  if (sort === "record") return [...teams].sort((a, b) => a.rank - b.rank);
  const value = sortNumber[sort];
  return [...teams].sort((a, b) => value(b) - value(a) || a.rank - b.rank);
}

export const teamRecord = (team: SeasonTeam) => winLossRecord(team.games, team.wins, team.ties);

/** The number on a team's card. */
export function teamValue(team: SeasonTeam, sort: TeamSort, year: number) {
  if (sort === "record") return teamRecord(team);
  if (sort === "pickups") return `${team.pickups ?? "-"}`;
  const value = sortNumber[sort](team);
  return sort === "points-for" || sort === "against" ? formatTeamPoints(value, year) : `${value}`;
}

/**
 * Who would make the playoffs today. The last spot goes to the top scorer left,
 * whatever their record (constitution 3.1). Null outside the regular season,
 * and with divisions, which seeded differently.
 */
export function playoffPicture(season: SeasonInfo, { stage, teams }: SeasonSummary) {
  if (stage !== "regular" || season.divisions > 1) return null;
  const spotsByRecord = season.playoff_team_count - 1;
  const rest = teams.filter((team) => team.rank > spotsByRecord).sort((a, b) => b.pointsFor - a.pointsFor);
  return { spotsByRecord, lastSpotManagerId: rest[0]?.managerId ?? null };
}

type Names = { fullName: (managerId: number) => string; shortName: (managerId: number) => string };

/** "They begin in Week 15 and seven teams get in." */
export const playoffsStart = (season: Pick<SeasonInfo, "regular_season_weeks" | "playoff_team_count">) =>
  `They begin in Week ${season.regular_season_weeks + 1} and ${numberWord(season.playoff_team_count)} teams get in.`;

/** The message behind the Playoffs button before they start. */
export function playoffsNotice(season: SeasonInfo, { stage, teams }: SeasonSummary, { shortName }: Names) {
  const start = playoffsStart(season);
  if (stage === "upcoming" || season.divisions > 1) return start;
  const bracketSize = 2 ** Math.ceil(Math.log2(season.playoff_team_count));
  const names = teams.slice(0, bracketSize - season.playoff_team_count).map((team) => shortName(team.managerId));
  if (!names.length) return start;
  const byes = names.length > 1 ? "byes" : "the bye";
  return stage === "seeded"
    ? `${start} ${listText(names)} ${names.length > 1 ? "have" : "has"} ${byes}.`
    : `${start} If the season ended today, ${listText(names)} would have ${byes}.`;
}

export function seasonEyebrow(season: SeasonInfo, { stage, lastWeek }: SeasonSummary) {
  return stage === "complete" || stage === "upcoming" ? "Season" : `Season · Week ${lastWeek} of ${season.total_weeks}`;
}

export function seasonSubtitle(season: SeasonInfo, summary: SeasonSummary, { shortName }: Names): string | undefined {
  const { stage, lastWeek, teams, final } = summary;
  switch (stage) {
    case "upcoming":
      return "The season hasn't started yet.";
    case "regular": {
      const left = season.regular_season_weeks - lastWeek;
      return left > 0
        ? `${sentenceCase(numberWord(left))} regular season week${left === 1 ? "" : "s"} left.`
        : "The regular season is over.";
    }
    case "seeded":
      return `The playoffs start in Week ${season.regular_season_weeks + 1}.`;
    case "playoffs": {
      const left = teams.filter((team) => team.outcome === "Still in the playoffs").length;
      return left > 1 ? `${sentenceCase(numberWord(left))} teams are still playing for the title.` : undefined;
    }
    case "complete": {
      const champion = teams.find((team) => team.managerId === season.champ);
      if (!champion || !final) return undefined;
      const name = shortName(champion.managerId);
      const opponent = shortName(final.opponentId);
      // Division winners and the top scorer left could be seeded above a better record.
      return champion.seed === null || champion.seed === champion.rank
        ? `${name} finished ${placeWord(champion.rank)}, then beat ${opponent} in the final.`
        : `${name} got in as the No. ${champion.seed} seed, then beat ${opponent} in the final.`;
    }
  }
}

type Fact = { label: string; value: string; detail: string; highlight?: boolean };

/** Everyone level on the highest number. */
const leaders = (teams: readonly SeasonTeam[], value: (team: SeasonTeam) => number) => {
  const top = Math.max(...teams.map(value));
  return teams.filter((team) => value(team) === top);
};

/** The four facts at the top, or null before there are any scores. */
export function seasonFacts(
  season: SeasonInfo,
  { stage, lastWeek, teams, bestWeeks, final }: SeasonSummary,
  { fullName, shortName }: Names
): [Fact, Fact, Fact, Fact] | null {
  if (!lastWeek || !teams.length || !bestWeeks.length) return null;
  const names = (managerIds: number[]) =>
    managerIds.length === 1 ? fullName(managerIds[0]) : listText(managerIds.map(shortName));
  const points = (value: number) => formatTeamPoints(value, season.year);
  const inRegularSeason = (text: string) => `${text} in the regular season`;

  const first = teams[0];
  const champion = teams.find((team) => team.managerId === season.champ);
  const mostPoints = leaders(teams, (team) => team.pointsFor);
  const mostHighWeeks = leaders(teams, (team) => team.highWeeks);
  const toiletBowlLoser = stage === "complete" && teams.find((team) => team.managerId === season.toilet_bowl_loser);
  const [best] = bestWeeks;

  return [
    stage === "complete" && champion
      ? {
          label: "Champion",
          value: fullName(champion.managerId),
          detail: final
            ? `Beat ${shortName(final.opponentId)} ${points(final.points)} to ${points(final.opponentPoints)}`
            : inRegularSeason(teamRecord(champion)),
          highlight: true,
        }
      : {
          label: "First place",
          value: fullName(first.managerId),
          detail: stage === "regular" ? `${teamRecord(first)} through Week ${lastWeek}` : inRegularSeason(teamRecord(first)),
          highlight: true,
        },
    {
      label: "Most points",
      value: names(mostPoints.map((team) => team.managerId)),
      detail:
        stage === "regular" ? `${points(mostPoints[0].pointsFor)} so far` : inRegularSeason(points(mostPoints[0].pointsFor)),
    },
    {
      label: "Best week",
      value: `${listText(bestWeeks.map((game) => shortName(game.managerId)))}, ${points(best.points)}`,
      detail: listText(bestWeeks.map((game) => `Week ${game.week} against ${shortName(game.opponentId)}`)),
    },
    toiletBowlLoser
      ? {
          label: "Toilet Bowl loser",
          value: fullName(toiletBowlLoser.managerId),
          detail: inRegularSeason(teamRecord(toiletBowlLoser)),
        }
      : {
          label: "Most high weeks",
          value: names(mostHighWeeks.map((team) => team.managerId)),
          detail: `Top score in ${mostHighWeeks[0].highWeeks} of ${count(lastWeek, "week")}${mostHighWeeks.length > 1 ? " each" : ""}`,
        },
  ];
}

/** How the season was laid out, besides its lineup. */
export function formatItems(season: SeasonInfo, teamCount: number) {
  const { regular_season_weeks: weeks, total_weeks: total, playoff_team_count: playoffTeams, divisions } = season;
  return [
    ...(teamCount ? [{ label: "Teams", value: `${teamCount}` }] : []),
    ...(divisions > 1 ? [{ label: "Divisions", value: `${divisions}` }] : []),
    { label: "Regular season", value: `Weeks 1-${weeks}` },
    { label: "Playoffs", value: `${playoffTeams} teams, Weeks ${weeks + 1}-${total}` },
  ];
}
