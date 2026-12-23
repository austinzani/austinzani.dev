import { formatPoints } from "./labels";
import { weekRanges } from "./week-ranges";

/** The columns read from season_draft. A pick nobody can name has no player. */
export type DraftRow = {
  overall_pick: number;
  round: number;
  manager_id: number;
  logo_path: string | null;
  player_id: number | null;
  player_name: string | null;
  position: string | null;
  headshot_path: string | null;
  nfl_team: string | null;
  season_points: number | null;
  finish: number | null;
};

export type DraftPick = {
  overall: number;
  round: number;
  managerId: number;
  logoPath: string | null;
  player: {
    id: number;
    name: string;
    position: string;
    headshotPath: string | null;
    nflTeam: string | null;
  } | null;
  /** The player's whole season, whoever had them. Null when no stats are saved, which doesn't prove they never played. */
  points: number | null;
  finish: number | null;
};

export type DraftSort = "pick" | "points";

export const readDraft = (rows: readonly DraftRow[]): DraftPick[] =>
  rows.map((row) => ({
    overall: row.overall_pick,
    round: row.round,
    managerId: row.manager_id,
    logoPath: row.logo_path,
    player:
      row.player_id === null
        ? null
        : {
            id: row.player_id,
            name: row.player_name ?? "Unknown player",
            position: row.position ?? "",
            headshotPath: row.headshot_path,
            nflTeam: row.nfl_team,
          },
    // season_draft gives 0 points to a player without stats, but no finish.
    points: row.finish === null ? null : row.season_points,
    finish: row.finish,
  }));

export function sortPicks(picks: readonly DraftPick[], sort: DraftSort) {
  const inOrder = [...picks].sort((a, b) => a.overall - b.overall);
  if (sort === "pick") return inOrder;
  const rank = (pick: DraftPick) => pick.points ?? (pick.player ? -1e6 : -1e7);
  return inOrder.sort((a, b) => rank(b) - rank(a));
}

/** Everyone who drafted, by name. */
export function draftTeams(picks: readonly DraftPick[], shortName: (managerId: number) => string) {
  const teams = new Map(
    picks.map(({ managerId, logoPath }) => [managerId, { managerId, name: shortName(managerId), logoPath }])
  );
  return [...teams.values()].sort((a, b) => a.name.localeCompare(b.name));
}

/** The line under a pick's name. `lastWeek` is 0 before the season starts. */
export function pickPoints(pick: DraftPick, lastWeek: number) {
  if (!pick.player) return "The saved draft doesn't name this pick";
  if (!lastWeek) return null;
  return pick.points === null ? "No stats" : `${formatPoints(pick.points)} points`;
}

/** Says which points the page shows. */
export function pointsNote(status: string, lastWeek: number) {
  if (!lastWeek) return "The season hasn't started, so there are no points yet.";
  const weeks = weekRanges(Array.from({ length: lastWeek }, (_, index) => index + 1));
  return `${
    status === "complete" ? "" : "The season isn't over. "
  }Points are the player's full total for ${weeks} by our scoring, including weeks on the bench or off the drafting team's roster. RB1 is the top running back over those weeks.`;
}
