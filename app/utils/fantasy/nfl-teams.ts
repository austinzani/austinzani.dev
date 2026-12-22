const NFL_TEAM_NAMES: Record<string, string> = {
  ARI: "Arizona Cardinals",
  ATL: "Atlanta Falcons",
  BAL: "Baltimore Ravens",
  BUF: "Buffalo Bills",
  CAR: "Carolina Panthers",
  CHI: "Chicago Bears",
  CIN: "Cincinnati Bengals",
  CLE: "Cleveland Browns",
  DAL: "Dallas Cowboys",
  DEN: "Denver Broncos",
  DET: "Detroit Lions",
  GB: "Green Bay Packers",
  HOU: "Houston Texans",
  IND: "Indianapolis Colts",
  JAX: "Jacksonville Jaguars",
  KC: "Kansas City Chiefs",
  LAC: "Los Angeles Chargers",
  LAR: "Los Angeles Rams",
  LV: "Las Vegas Raiders",
  MIA: "Miami Dolphins",
  MIN: "Minnesota Vikings",
  NE: "New England Patriots",
  NO: "New Orleans Saints",
  NYG: "New York Giants",
  NYJ: "New York Jets",
  PHI: "Philadelphia Eagles",
  PIT: "Pittsburgh Steelers",
  SEA: "Seattle Seahawks",
  SF: "San Francisco 49ers",
  TB: "Tampa Bay Buccaneers",
  TEN: "Tennessee Titans",
  WAS: "Washington Commanders",
};

type NflTeamRow = { year: number; week?: number | null; nfl_team: string | null };

/**
 * Which NFL team's logo to show for a player, from any rows that carry a year
 * and nfl_team (player_career and player_season both do).
 *
 * With a season, the team they finished that season on, or null if unknown.
 * Without one, their current team, or their last if they've retired.
 */
export function nflTeamToShow(rows: readonly NflTeamRow[], season?: number | null): string | null {
  let latest: NflTeamRow | null = null;
  for (const row of rows) {
    if (!row.nfl_team || (season != null && row.year !== season)) continue;
    const isLater =
      !latest ||
      row.year > latest.year ||
      (row.year === latest.year && (row.week ?? 0) >= (latest.week ?? 0));
    if (isLater) latest = row;
  }
  return latest?.nfl_team ?? null;
}

/** "Detroit Lions" for "DET", or null for a code we don't know. */
export function nflTeamName(team: string | null | undefined): string | null {
  return (team && NFL_TEAM_NAMES[team]) || null;
}

/** Where the team's logo sits in the fantasy-images bucket. */
export function nflLogoPath(team: string | null | undefined): string | null {
  return nflTeamName(team) ? `players/${team}.webp` : null;
}
