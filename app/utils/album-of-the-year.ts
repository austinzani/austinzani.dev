/**
 * The annual countdown reveals #1 on Christmas Day (Eastern), so before then the
 * most recent fully revealed list is last year's.
 */
export function latestRevealedCountdownYear(easternNow: Date): number {
  const year = easternNow.getFullYear();
  const isRevealed = easternNow.getMonth() === 11 && easternNow.getDate() >= 25;
  return isRevealed ? year : year - 1;
}
