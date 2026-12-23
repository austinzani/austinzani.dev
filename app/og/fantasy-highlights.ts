import type { Bid, Received, Trade } from "~/utils/fantasy/moves";
import { listText } from "../utils/fantasy/labels";
import type { CareerSeason } from "~/utils/fantasy/player-page";

/** "McCaffrey", "St. Brown" or "Beckham Jr.". A defense keeps its whole name. */
export function lastName(name: string, position?: string | null) {
  const rest = name.trim().split(/\s+/).slice(1).join(" ");
  return position === "DST" || !rest ? name : rest;
}

export type StarterSeason = {
  year: number;
  /** Null when nobody started the player that season. */
  points: number | null;
  managerIds: number[];
  isTop: boolean;
};

/** Every season from the first start to the last, oldest first. An unfinished season has no final No. 1. */
export function starterSeasons(seasons: readonly CareerSeason[], unfinishedYears: readonly number[]): StarterSeason[] {
  const started = seasons.filter((season) => season.stints.some((stint) => stint.starts));
  if (!started.length) return [];
  const years = started.map((season) => season.year);
  const first = Math.min(...years);
  return Array.from({ length: Math.max(...years) - first + 1 }, (_, index) => {
    const year = first + index;
    const season = started.find((row) => row.year === year);
    return {
      year,
      points: season ? season.startPoints : null,
      managerIds: [...new Set(season?.stints.filter((stint) => stint.starts).map((stint) => stint.managerId))],
      isTop: season?.finish === 1 && !unfinishedYears.includes(year),
    };
  });
}

/** One or two names on their own lines, or the first and how many more. */
export const managerLines = (names: readonly string[]) =>
  names.length > 2 ? [names[0], `+${names.length - 1} more`] : [...names];

const pointsAfter = (got: readonly Received[]) =>
  got.reduce((sum, item) => sum + (item.kind === "player" ? item.startsAfter.points : 0), 0);

/** Top scorer first. */
const byPoints = (got: readonly Received[]) => [...got].sort((a, b) => pointsAfter([b]) - pointsAfter([a]));

const receivedText = (got: readonly Received[]) =>
  listText(got.map((item) => (item.kind === "money" ? `$${item.amount}` : lastName(item.player.name, item.player.position))));

export type Highlight = {
  label: string;
  title: string;
  detail: string;
  value: { kind: "points" | "bid"; amount: number };
  players: { position: string; headshotPath: string | null }[];
};

/** The trade whose players scored most as starters afterwards, told from the side that got more. */
function tradeHighlight(trades: readonly Trade[], shortName: (managerId: number) => string): Highlight | null {
  const total = (trade: Trade) => trade.sides.reduce((sum, side) => sum + pointsAfter(side.got), 0);
  const trade = trades.reduce<Trade | null>((best, next) => (!best || total(next) > total(best) ? next : best), null);
  if (!trade) return null;
  const [side, ...others] = [...trade.sides].sort(
    (a, b) => pointsAfter(b.got) - pointsAfter(a.got) || b.got.length - a.got.length
  );
  if (!side?.got.length || !others.length) return null;
  const [other] = others;
  const got = byPoints(side.got);
  const [only] = got;
  return {
    label: "Biggest trade",
    title: got.length === 1 && only.kind === "player" ? only.player.name : receivedText(got),
    detail:
      others.length > 1
        ? `To ${shortName(side.managerId)} in a ${trade.sides.length}-team trade`
        : `${shortName(other.managerId)} to ${shortName(side.managerId)}${other.got.length ? `, for ${receivedText(byPoints(other.got))}` : ""}`,
    value: { kind: "points", amount: pointsAfter(side.got) },
    players: got.flatMap((item) => (item.kind === "player" ? [item.player] : [])),
  };
}

/** Up to three rows: the biggest trade, the biggest bid, and the bid that paid off most. */
export function moveHighlights(trades: readonly Trade[], bids: readonly Bid[], shortName: (managerId: number) => string): Highlight[] {
  const biggest = [...bids].sort((a, b) => b.amount - a.amount || b.startsAfter.points - a.startsAfter.points)[0];
  const best = [...bids].sort((a, b) => b.startsAfter.points - a.startsAfter.points || a.amount - b.amount)[0];
  const who = (bid: Bid) => `${shortName(bid.managerId)}, ${bid.when.charAt(0).toLowerCase()}${bid.when.slice(1)}`;
  const trade = tradeHighlight(trades, shortName);
  return [
    ...(trade ? [trade] : []),
    ...(biggest
      ? [{ label: "Biggest bid", title: biggest.player.name, detail: who(biggest), value: { kind: "bid" as const, amount: biggest.amount }, players: [biggest.player] }]
      : []),
    ...(best && best.id !== biggest.id && best.startsAfter.points > 0
      ? [{ label: "Best pickup by bid", title: best.player.name, detail: `${who(best)}, for $${best.amount}`, value: { kind: "points" as const, amount: best.startsAfter.points }, players: [best.player] }]
      : []),
  ];
}
