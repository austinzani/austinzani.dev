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

/** A team's points in a game or season. The league scored in whole points until 2015. */
export function formatTeamPoints(points: number, year: number) {
  return formatPoints(points, year < 2015 ? 0 : 2);
}

/** "A", "A and B", or "A, B, and C". */
export function listText(items: readonly string[], word: "and" | "or" = "and") {
  if (items.length < 3) return items.join(` ${word} `);
  return `${items.slice(0, -1).join(", ")}, ${word} ${items[items.length - 1]}`;
}

const numberWords = ["no", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"];
const placeWords = ["", "first", "second", "third", "fourth", "fifth", "sixth", "seventh", "eighth", "ninth", "tenth"];

/** "seven", or "14" above ten. */
export const numberWord = (value: number) => numberWords[value] ?? `${value}`;

/** "3rd" */
export function ordinal(place: number) {
  const suffix = place % 100 > 10 && place % 100 < 14 ? "th" : ["th", "st", "nd", "rd"][place % 10] ?? "th";
  return `${place}${suffix}`;
}

/** "third", or "14th" above ten. */
export const placeWord = (place: number) => placeWords[place] || ordinal(place);

export const sentenceCase = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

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
