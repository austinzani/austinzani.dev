/** How the manager card draws a career, by number of seasons played. */
export const MAX_BARS = 15;

export type ManagerSeason = { year: number; wins: number; losses: number; playoffs: boolean; title: boolean };

export type ManagerChart =
  | { kind: "tiles"; seasons: ManagerSeason[] }
  | { kind: "bars"; seasons: ManagerSeason[] }
  | { kind: "trimmed"; earlier: { from: number; to: number; wins: number; losses: number; playoffs: number }; seasons: ManagerSeason[] };

/**
 * 1–3 seasons: one tile per season (a bar chart with one bar looks empty).
 * 4–15: one bar per season played.
 * 16+: the last 15 as bars, earlier seasons rolled into one summary box.
 */
export function managerChart(seasons: ManagerSeason[]): ManagerChart {
  const sorted = [...seasons].sort((a, b) => a.year - b.year);
  if (sorted.length <= 3) return { kind: "tiles", seasons: sorted };
  if (sorted.length <= MAX_BARS) return { kind: "bars", seasons: sorted };
  const earlier = sorted.slice(0, sorted.length - MAX_BARS);
  return {
    kind: "trimmed",
    seasons: sorted.slice(-MAX_BARS),
    earlier: {
      from: earlier[0].year,
      to: earlier[earlier.length - 1].year,
      wins: earlier.reduce((sum, season) => sum + season.wins, 0),
      losses: earlier.reduce((sum, season) => sum + season.losses, 0),
      playoffs: earlier.filter((season) => season.playoffs).length,
    },
  };
}
