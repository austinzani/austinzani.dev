export type PopUpTarget = { playerId: number; season: number };

const PLAYER = "player";
const SEASON = "player_season";

const toTarget = (player: string | null | undefined, season: string | null): PopUpTarget | null =>
  /^\d{1,9}$/.test(player ?? "") && /^\d{4}$/.test(season ?? "")
    ? { playerId: Number(player), season: Number(season) }
    : null;

const toSearch = (params: URLSearchParams) => ([...params].length ? `?${params}` : "");

/** Which pop-up a page's query string asks for, if any. */
export function readPopUp(search: string): PopUpTarget | null {
  const params = new URLSearchParams(search);
  return toTarget(params.get(PLAYER), params.get(SEASON));
}

export function withPopUp(search: string, { playerId, season }: PopUpTarget) {
  const params = new URLSearchParams(search);
  params.set(PLAYER, `${playerId}`);
  params.set(SEASON, `${season}`);
  return toSearch(params);
}

export function withoutPopUp(search: string) {
  const params = new URLSearchParams(search);
  params.delete(PLAYER);
  params.delete(SEASON);
  return toSearch(params);
}

/** The pop-up for a link made by fantasyPaths.player with a season. Other links have none. */
export const popUpFromLink = (pathname: string, search: string): PopUpTarget | null =>
  toTarget(/^\/fantasy_football\/players\/(\d+)$/.exec(pathname)?.[1], new URLSearchParams(search).get("season"));
