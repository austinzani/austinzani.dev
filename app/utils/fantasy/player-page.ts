import type { Database } from "../../../db_types";
import { finishLabel, formatPoints } from "./labels";
import { count } from "./league-home";
import { nflTeamName } from "./nfl-teams";
import { weekRanges } from "./week-ranges";

type StoredCareerRow = Database["public"]["Functions"]["player_career"]["Returns"][number];
type AlwaysSet = "year" | "position" | "season_points" | "full_rosters_known";
/** The generated types miss that these can be null. */
export type CareerRow = Pick<StoredCareerRow, AlwaysSet> & {
  [Column in Exclude<keyof StoredCareerRow, AlwaysSet>]: StoredCareerRow[Column] | null;
};

/** One manager's time with a player in one season. */
export type Stint = {
  managerId: number;
  logoPath: string | null;
  /** Weeks on the team, or weeks started before full rosters were saved. */
  weeks: number[];
  starts: number;
  points: number;
  inferredStarts: number;
  acquiredBy: string | null;
  draftRound: number | null;
  fromManagerId: number | null;
};

export type CareerSeason = {
  year: number;
  rostersKnown: boolean;
  /** False when no stats are saved for the player in the league's weeks. They may still have played. */
  hasPlayed: boolean;
  points: number;
  finish: number | null;
  nflTeam: string | null;
  stints: Stint[];
  startPoints: number;
  /** Points nobody started, by why. */
  leftovers: { label: string; points: number }[];
};

type NameOf = (managerId: number) => string;

const isShown = ({ points }: { points: number }) => Math.abs(points) >= 0.05;

/** player_career rows as seasons, newest first. */
export function careerSeasons(rows: readonly CareerRow[]): CareerSeason[] {
  const seasons = new Map<number, CareerSeason>();
  for (const row of rows) {
    const season = seasons.get(row.year) ?? {
      year: row.year,
      rostersKnown: row.full_rosters_known,
      hasPlayed: row.season_games !== null,
      points: row.season_points,
      finish: row.finish,
      nflTeam: row.nfl_team,
      stints: [],
      startPoints: row.season_start_points ?? 0,
      leftovers: (row.full_rosters_known
        ? [
            { label: "On the bench", points: row.season_bench_points ?? 0 },
            { label: "Not on a team", points: row.season_no_team_points ?? 0 },
          ]
        : [{ label: "Not started, or not on a team", points: row.season_unstarted_points ?? 0 }]
      ).filter(isShown),
    };
    if (row.manager_id !== null) {
      season.stints.push({
        managerId: row.manager_id,
        logoPath: row.logo_path,
        weeks: row.weeks ?? [],
        starts: row.starts ?? 0,
        points: row.start_points ?? 0,
        inferredStarts: row.inferred_starts ?? 0,
        acquiredBy: row.acquired_by,
        draftRound: row.draft_round,
        fromManagerId: row.from_manager_id,
      });
    }
    seasons.set(row.year, season);
  }
  return [...seasons.values()].sort((a, b) => b.year - a.year);
}

const startsOf = (season: CareerSeason) => season.stints.reduce((sum, stint) => sum + stint.starts, 0);

/** Who had the player. The title is null for one manager, whose full name goes there. */
export function ownersText(season: CareerSeason, name: NameOf): { title: string | null; detail: string | null } {
  const { stints, rostersKnown } = season;
  if (!stints.length) {
    return rostersKnown
      ? { title: "Not on a team", detail: null }
      : { title: "No known starts", detail: "Benches weren't saved" };
  }
  if (stints.length === 1) {
    return { title: null, detail: `${formatPoints(season.startPoints)} in ${count(startsOf(season), "start")}` };
  }
  const names = stints.map((stint) => name(stint.managerId));
  const [first, second] = stints;
  const isInTurn = Math.max(...first.weeks) < Math.min(...second.weeks);
  return {
    title: `${stints.length} managers`,
    detail: names.length > 2 ? names.join(", ") : names.join(isInTurn ? ", then " : " and "),
  };
}

/** "Weeks 1-7, 7 starts", or "Started weeks 1-7, 7 starts" before full rosters. */
export function stintText({ weeks, starts, inferredStarts }: Stint, rostersKnown: boolean) {
  const range = weekRanges(weeks);
  return [
    rostersKnown ? range : `Started ${range.toLowerCase()}`,
    count(starts, "start"),
    ...(inferredStarts ? [`${inferredStarts} inferred`] : []),
  ].join(", ");
}

/** How a manager got the player, or null when there's no record. */
export function acquiredText({ acquiredBy, draftRound, fromManagerId }: Stint, name: NameOf) {
  switch (acquiredBy) {
    case "draft":
      return `Drafted in round ${draftRound}`;
    case "trade":
      return fromManagerId === null ? "Trade" : `Trade with ${name(fromManagerId)}`;
    case "waiver":
    case "free_agent":
      return "Picked up";
    case "commissioner":
      return "Added by the commissioner";
    default:
      return null;
  }
}

/** Everyone who started the player, most points first. */
export function managerTotals(seasons: readonly CareerSeason[]) {
  const totals = new Map<number, { id: number; seasons: number; starts: number; points: number }>();
  for (const { managerId, starts, points } of seasons.flatMap((season) => season.stints)) {
    const total = totals.get(managerId) ?? { id: managerId, seasons: 0, starts: 0, points: 0 };
    totals.set(managerId, {
      id: managerId,
      seasons: total.seasons + 1,
      starts: total.starts + starts,
      points: Number((total.points + points).toFixed(2)),
    });
  }
  return [...totals.values()].filter((total) => total.starts).sort((a, b) => b.points - a.points || b.starts - a.starts);
}

export type BestGame = { points: number; managerId: number; year: number; week: number };

/** The four facts at the top of a player's page. */
export function playerFacts(seasons: readonly CareerSeason[], position: string, bestGame: BestGame | null, name: NameOf) {
  const totals = managerTotals(seasons);
  const starts = totals.reduce((sum, total) => sum + total.starts, 0);
  const started = seasons.filter((season) => startsOf(season));
  const played = seasons.filter((season) => season.hasPlayed);
  const finishes = played.flatMap((season) => (season.finish === null ? [] : [season.finish]));
  const bestFinish = finishes.length ? Math.min(...finishes) : null;
  const best = played.reduce<CareerSeason | null>((top, season) => (!top || season.points > top.points ? season : top), null);
  // Before 2018 a start can be missing from the records.
  const noStarts = seasons.length && seasons.every((season) => season.rostersKnown) ? "Never started" : "No known starts";
  const noStats = { value: "None", detail: "No stats in league weeks" };
  const bestOwner = !best
    ? null
    : best.stints.length === 1
    ? name(best.stints[0].managerId)
    : ownersText(best, name).title;

  return [
    {
      label: "Career in the league",
      value: formatPoints(totals.reduce((sum, total) => sum + total.points, 0)),
      detail: starts
        ? `Points in ${count(starts, "start")} since ${Math.min(...started.map((season) => season.year))}`
        : noStarts,
    },
    {
      label: "Best finish",
      highlight: true,
      ...(bestFinish === null
        ? noStats
        : {
            value: finishLabel(position, bestFinish),
            detail: played
              .filter((season) => season.finish === bestFinish)
              .map((season) => season.year)
              .reverse()
              .join(", "),
          }),
    },
    {
      label: "Best season",
      ...(best ? { value: formatPoints(best.points), detail: `${bestOwner}, ${best.year}` } : noStats),
    },
    {
      label: "Best game",
      ...(bestGame
        ? {
            value: formatPoints(bestGame.points),
            detail: `${name(bestGame.managerId)}, ${bestGame.year} Week ${bestGame.week}`,
          }
        : { value: "None", detail: noStarts }),
    },
  ] as const;
}

const positionNames: Record<string, string> = {
  QB: "Quarterback",
  RB: "Running back",
  WR: "Wide receiver",
  TE: "Tight end",
  K: "Kicker",
  DST: "Defense",
};
export const positionName = (position: string) => positionNames[position] ?? position;

/** A defense is a whole team. */
export const themOrHim = (position: string) => (position === "DST" ? "them" : "him");

export const startedByText = (managers: number, position: string) =>
  managers
    ? `${count(managers, "manager")} ${managers > 1 ? "have" : "has"} started ${themOrHim(position)}.`
    : `No manager is known to have started ${themOrHim(position)}.`;

// Codes are today's teams, so older seasons need the city they played in then.
const formerCities: Record<string, { city: string; lastYear: number }> = {
  LAR: { city: "St. Louis", lastYear: 2015 },
  LAC: { city: "San Diego", lastYear: 2016 },
  LV: { city: "Oakland", lastYear: 2019 },
};

/** "Washington", or the full name where two teams share a city. */
export function nflTeamPlace(team: string | null, year: number) {
  const name = nflTeamName(team);
  if (!team || !name) return null;
  const former = formerCities[team];
  if (former && year <= former.lastYear) return former.city;
  return /^(New York|Los Angeles) /.test(name) ? name : name.slice(0, name.lastIndexOf(" "));
}

/** What to look up for a typed name. Names are stored without accents. */
export function searchText(typed: string, withoutSuffix = false) {
  const text = typed.normalize("NFD").replace(/\p{Diacritic}/gu, "").trim();
  return withoutSuffix ? text.replace(/\s+(jr|sr|ii|iii|iv|v)\.?$/i, "") : text;
}
