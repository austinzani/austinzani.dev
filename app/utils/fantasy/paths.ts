const ROOT = "/fantasy_football";

function withQuery(path: string, query: Record<string, string | number | undefined>) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined) params.set(key, `${value}`);
  }
  const text = params.toString();
  return text ? `${path}?${text}` : path;
}

/**
 * Every link between fantasy pages. Pages are built separately, so link
 * through here and change an address here if a page ends up elsewhere.
 */
export const fantasyPaths = {
  league: () => ROOT,
  season: (year: number) => `${ROOT}/season/${year}`,
  /** The old week view inside the season page, until the games page takes over. */
  seasonWeek: (year: number, week: number) =>
    withQuery(`${ROOT}/season/${year}`, { view: "week-by-week", week }),
  games: (year: number, options: { week?: number; view?: "weekly" | "playoffs" } = {}) =>
    withQuery(`${ROOT}/season/${year}/games`, { view: options.view, week: options.week }),
  /** Either side's manager id opens the same matchup. */
  matchup: (year: number, week: number, managerId: number) =>
    `${ROOT}/season/${year}/games/${week}/${managerId}`,
  draft: (year: number, options: { managerId?: number } = {}) =>
    withQuery(`${ROOT}/season/${year}/draft`, {
      view: options.managerId === undefined ? undefined : "team",
      manager: options.managerId,
    }),
  moves: (year: number) => `${ROOT}/season/${year}/moves`,
  managers: () => `${ROOT}/managers`,
  manager: (managerId: number) => `${ROOT}/manager/${managerId}`,
  headToHead: (managerId: number, opponentId: number) =>
    withQuery(`${ROOT}/head_to_head`, { team_one: managerId, team_two: opponentId }),
  players: () => `${ROOT}/players`,
  /** Pass the season when the link is about one season of theirs. */
  player: (playerId: number, season?: number) => withQuery(`${ROOT}/players/${playerId}`, { season }),
};
