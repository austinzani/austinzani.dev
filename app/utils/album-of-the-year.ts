/**
 * The annual countdown reveals #1 on Christmas Day (Eastern), so before then the
 * most recent fully revealed list is last year's.
 */
export function latestRevealedCountdownYear(easternNow: Date): number {
  const year = easternNow.getFullYear();
  const isRevealed = easternNow.getMonth() === 11 && easternNow.getDate() >= 25;
  return isRevealed ? year : year - 1;
}

/** #n of a countdown opens on Dec (26 − n): #25 on Dec 1, #1 on Christmas. */
export function countdownRevealDay(rank: number): number {
  return 26 - rank;
}

/**
 * Same rule the music pages use: the current year's list is hidden until
 * December, then one album opens per day (Eastern). Past years are open.
 */
export function isCountdownAlbumRevealed(year: number, rank: number, easternNow: Date): boolean {
  if (year < easternNow.getFullYear()) return true;
  if (year > easternNow.getFullYear()) return false;
  if (easternNow.getMonth() !== 11) return false;
  return easternNow.getDate() >= countdownRevealDay(rank);
}
