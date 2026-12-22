import { capitalizeFirstLetter } from "../helpers";

/** "WR4", "D/ST14", or just "RB" when the player has no finish that season. */
export function finishLabel(position: string, finish: number | null | undefined) {
  return `${position === "DST" ? "D/ST" : position}${finish ?? ""}`;
}

/** One decimal for player points. Pass 2 for team scores. */
export function formatPoints(points: number, decimals = 1) {
  const rounded = Number(points.toFixed(decimals)) || 0;
  return rounded.toLocaleString("en-US", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

/** Names are stored in lower case. */
export function managerName(name: string) {
  return capitalizeFirstLetter(name.trim());
}

/**
 * First names by manager id, with a last initial where two managers share one.
 * Pass every manager the league has had, so a name never means two people.
 */
export function shortManagerNames(
  managers: readonly { id: number; name: string }[]
): Record<number, string> {
  const parts = managers.map(({ id, name }) => {
    const words = managerName(name).split(/\s+/);
    return { id, first: words[0], last: words.length > 1 ? words[words.length - 1] : "" };
  });
  return Object.fromEntries(
    parts.map(({ id, first, last }) => {
      const isShared = parts.some((other) => other.id !== id && other.first === first);
      return [id, isShared && last ? `${first} ${last.charAt(0)}` : first];
    })
  );
}
