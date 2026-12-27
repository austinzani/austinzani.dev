import type { Database } from "../../../db_types";
import { formatPoints, listText } from "./labels";
import { count } from "./league-home";
import { moveTiming, moveWhen, weekTimes } from "./move-week";
import { weekRanges } from "./week-ranges";

type Functions = Database["public"]["Functions"];
type StoredTradeItem = Functions["trade_history"]["Returns"][number];
type StoredBid = Functions["season_waiver_bids"]["Returns"][number];

/** The generated types miss that an item is a player or money, and that either end can be nobody. */
export type TradeRow = Pick<StoredTradeItem, "transaction_id"> & {
  week: number | null;
  occurred_at: string | null;
  during_week: number | null;
} & {
  [Column in
    | "from_manager_id"
    | "to_manager_id"
    | "player_id"
    | "player_name"
    | "position"
    | "headshot_path"
    | "nfl_team"
    | "faab"
    | "season_points"
    | "finish"
    | "start_points_after"
    | "start_weeks_after"]: StoredTradeItem[Column] | null;
};

export type BidRow = Omit<StoredBid, "occurred_at" | "during_week" | "headshot_path" | "nfl_team" | "season_points" | "finish"> & {
  [Column in "occurred_at" | "during_week" | "headshot_path" | "nfl_team" | "season_points" | "finish"]: StoredBid[Column] | null;
};

/** What the player scored in the new team's lineup, until that team let them go. */
export type StartsAfter = { points: number; weeks: number[] };

type MovedPlayer = {
  player: { id: number; name: string; position: string; headshotPath: string | null; nflTeam: string | null };
  /** The player's whole season, whoever had them. Null without saved stats. */
  points: number | null;
  finish: number | null;
  startsAfter: StartsAfter;
};

export type Received = { fromId: number | null } & (
  | ({ kind: "player" } & MovedPlayer)
  | { kind: "money"; amount: number }
);
export type TradeSide = { managerId: number; got: Received[]; dropped: string[] };
/** `when` reads "Before Week 7": the first week the new teams could use what they got. */
export type Trade = { id: number; when: string; sides: TradeSide[] };
export type Bid = MovedPlayer & { id: number; amount: number; when: string; managerId: number };

const movedPlayer = (
  row: Pick<
    TradeRow,
    "position" | "headshot_path" | "nfl_team" | "season_points" | "finish" | "start_points_after" | "start_weeks_after"
  >,
  id: number,
  name: string | null
): MovedPlayer => ({
  player: {
    id,
    name: name ?? "Unknown player",
    position: row.position ?? "",
    headshotPath: row.headshot_path,
    nflTeam: row.nfl_team,
  },
  points: row.season_points,
  finish: row.finish,
  startsAfter: { points: row.start_points_after ?? 0, weeks: row.start_weeks_after ?? [] },
});

type Season = { year: number; totalWeeks: number };

const whenMoved = (
  { year, totalWeeks }: Season,
  { week, occurred_at: occurredAt, during_week: duringWeek }: Pick<TradeRow, "week" | "occurred_at" | "during_week">
) => moveWhen(moveTiming({ year, filedWeek: week, occurredAt, duringWeek }), totalWeeks);

/** Trades in the order they happened, with what each manager received. */
export function readTrades(
  rows: readonly TradeRow[],
  season: Season,
  shortName: (managerId: number) => string
): Trade[] {
  const trades = new Map<number, { first: TradeRow; sides: Map<number, TradeSide> }>();
  for (const row of rows) {
    const trade = trades.get(row.transaction_id) ?? { first: row, sides: new Map() };
    trades.set(row.transaction_id, trade);
    const side = (managerId: number) => {
      const found = trade.sides.get(managerId) ?? { managerId, got: [], dropped: [] };
      trade.sides.set(managerId, found);
      return found;
    };
    const { from_manager_id: fromId, to_manager_id: toId } = row;
    const giver = fromId === null ? null : side(fromId);
    if (toId === null) {
      if (row.player_name) giver?.dropped.push(row.player_name);
    } else if (row.player_id !== null) {
      side(toId).got.push({ kind: "player", fromId, ...movedPlayer(row, row.player_id, row.player_name) });
    } else if (row.faab !== null) {
      side(toId).got.push({ kind: "money", fromId, amount: row.faab });
    }
  }
  // One without a time goes by its filed week, after the ones known to have come before.
  const order = ({ week, occurred_at: at }: TradeRow) => (at ? Date.parse(at) : weekTimes(season.year, week ?? 0).over);
  return [...trades]
    .sort(([, a], [, b]) => order(a.first) - order(b.first))
    .map(([id, { first, sides }]) => ({
      id,
      when: whenMoved(season, first),
      sides: [...sides.values()].sort((a, b) => shortName(a.managerId).localeCompare(shortName(b.managerId))),
    }));
}

/** One trade in a line, from one manager's side. */
export type TradeSummary = {
  id: number;
  year: number;
  when: string;
  /** Everyone else in the trade. */
  withIds: number[];
  got: string[];
  gave: string[];
  /**
   * What the new players scored as starters for this manager, minus what the ones they
   * gave up scored for their new teams. Null when waiver money changed hands.
   */
  net: number | null;
};

/** Before this only each team's number of trades was saved. */
export const FIRST_YEAR_WITH_MOVES = 2018;

const itemName = (item: Received) => (item.kind === "money" ? `$${item.amount}` : item.player.name);

export function summarizeTrade({ id, when, sides }: Trade, year: number, managerId: number): TradeSummary {
  const got = sides.find((side) => side.managerId === managerId)?.got ?? [];
  const gave = sides.flatMap((side) => side.got.filter((item) => item.fromId === managerId));
  const points = (items: Received[]) =>
    items.reduce((sum, item) => sum + (item.kind === "player" ? item.startsAfter.points : 0), 0);
  return {
    id,
    year,
    when,
    withIds: sides.map((side) => side.managerId).filter((otherId) => otherId !== managerId),
    got: got.map(itemName),
    gave: gave.map(itemName),
    net: [...got, ...gave].some((item) => item.kind === "money") ? null : points(got) - points(gave),
  };
}

/** "2025, before Week 7", "With Tony", "Got A, B" and "Gave C". */
export const tradeText = (trade: TradeSummary, shortName: (managerId: number) => string) => ({
  label: `${trade.year}, ${trade.when.charAt(0).toLowerCase()}${trade.when.slice(1)}`,
  title: `With ${listText(trade.withIds.map(shortName))}`,
  got: `Got ${trade.got.join(", ") || "nothing"}`,
  gave: `Gave ${trade.gave.join(", ") || "nothing"}`,
});

export type YearTrade = Trade & { year: number };

/** Trades from any number of seasons, newest first. */
export function readAllTrades(
  rows: readonly (TradeRow & { year: number })[],
  totalWeeks: ReadonlyMap<number, number>,
  shortName: (managerId: number) => string
): YearTrade[] {
  const years = [...new Set(rows.map((row) => row.year))].sort((a, b) => b - a);
  return years.flatMap((year) =>
    readTrades(
      rows.filter((row) => row.year === year),
      { year, totalWeeks: totalWeeks.get(year) ?? 17 },
      shortName
    )
      .reverse()
      .map((trade) => ({ ...trade, year }))
  );
}

export const isInTrade = (trade: Trade, managerId: number) =>
  trade.sides.some((side) => side.managerId === managerId);

export const readBids = (rows: readonly BidRow[], season: Season): Bid[] =>
  rows.map((row) => ({
    id: row.transaction_id,
    amount: row.bid,
    when: whenMoved(season, row),
    managerId: row.manager_id,
    ...movedPlayer(row, row.player_id, row.player_name),
  }));

/** "186.6 for Aaron, Weeks 2-10" */
export const startsText = ({ points, weeks }: StartsAfter, name: string) =>
  weeks.length ? `${formatPoints(points)} for ${name}, ${weekRanges(weeks)}` : `No starts for ${name}`;

/**
 * Commissioner moves count from here. Before Week 1 they only set up rosters: in 2020
 * they were the draft, typed in by hand.
 */
export const commissionerMovesFrom = (year: number) => new Date(weekTimes(year, 1).kickoff).toISOString();

type StoredCounts = {
  /** Completed moves of each kind. */
  waivers: number;
  freeAgents: number;
  /** From `commissionerMovesFrom` on. */
  commissioner: number;
  /** Waiver claims that didn't go through. */
  failed: number;
  pickups: number;
  /** Winning claims with a bid above $0. */
  paidClaims: number;
};

export type MoveCounts = { drops: number; freeClaims: number; failed: number; commissioner: number };

/** Every completed waiver or free agent move either adds a player or only drops one. */
export const moveCounts = ({ waivers, freeAgents, commissioner, failed, pickups, paidClaims }: StoredCounts): MoveCounts => ({
  drops: waivers + freeAgents - pickups,
  freeClaims: waivers - paidClaims,
  failed,
  commissioner,
});

/** Null counts mean the moves themselves weren't saved. */
export function pickupsNote(counts: MoveCounts | null) {
  if (!counts) return "Players added in the season, from ESPN's saved totals.";
  const { drops, failed, commissioner } = counts;
  const left = [
    ...(drops ? [`${count(drops, "drop")} with no pickup`] : []),
    ...(failed ? [`${count(failed, "waiver claim")} that failed`] : []),
    ...(commissioner ? [`${count(commissioner, "move")} the commissioner made during the season`] : []),
  ];
  return `Waiver claims and free agents added.${left.length ? ` Not counted: ${listText(left)}.` : ""}`;
}

type BidsNoteInput = { year: number; budget: number | null; isOver: boolean; movesKnown: boolean; freeClaims: number };

export function bidsNote({ year, budget, isOver, movesKnown, freeClaims }: BidsNoteInput) {
  if (budget === null) return `There ${isOver ? "were" : "are"} no bids in ${year}. Claims ${isOver ? "went" : "go"} by waiver order.`;
  if (!movesKnown) return `Each team had $${budget} to bid with in ${year}, but the bids weren't saved.`;
  return [
    `Each team ${isOver ? "had" : "gets"} $${budget} for the season.`,
    ...(freeClaims ? [`${count(freeClaims, "claim")} won with a $0 bid.`] : []),
    "Points on the right are the player's starts for that team, until it let them go.",
  ].join(" ");
}

export function tradesNote(isOver: boolean, lastWeek: number) {
  const weeks = weekRanges(Array.from({ length: lastWeek }, (_, index) => index + 1));
  return `${
    isOver ? "Position finish and points cover the full season." : `The season isn't over. Position finish and points cover ${weeks} so far.`
  } The last line is what the player scored as a starter for that team after the trade, until it let them go.`;
}
