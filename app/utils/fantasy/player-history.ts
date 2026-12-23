import type { Database, Json } from "../../../db_types";
import { formatPoints, listText, numberWord } from "./labels";
import { count } from "./league-home";
import { moveTiming, moveWhen, weekTimes } from "./move-week";
import { themOrHim } from "./player-page";
import { weekRanges } from "./week-ranges";

type StoredMove = Database["public"]["Functions"]["player_moves"]["Returns"][number];
/** The generated types miss that these can be null. */
export type HistoryMove = { type: string; also_moved: Json | null } & {
  [Column in "week" | "occurred_at" | "from_manager_id" | "to_manager_id" | "draft_round" | "draft_pick" | "bid" | "during_week"]: StoredMove[Column] | null;
};

export type HistoryWeek = {
  week: number;
  points: number | null;
  /** Null when nobody had the player, or nobody is known to have started them. */
  managerId: number | null;
  isStarter: boolean;
  isInferred: boolean;
  /** Who picked the player up after the week's games, but before its lineups were saved. */
  joinedLaterId?: number;
};

export type SeasonFinal = { week: number; winnerId: number; loserId: number; margin: number };

type HistoryInput = {
  year: number;
  weeks: readonly HistoryWeek[];
  /** Oldest first, as player_moves returns them. */
  moves: readonly HistoryMove[];
  /** False before 2018, when only starters were saved. */
  rostersKnown: boolean;
  /** The last week the league has played this season. */
  lastWeek: number;
  /** The league's last week, played or not. */
  totalWeeks: number;
  final: SeasonFinal | null;
  position: string;
  name: (managerId: number) => string;
};

export type HistoryLine = { when: string; title: string; detail: string | null };
/** A line goes after a move, or first at -1, and then by week. The move's own line comes at 0. */
type PlacedLine = HistoryLine & { after: number; week: number };

type MovedItem = { name: string; from: number | null; to: number | null };

function movedItems(items: Json | null): MovedItem[] {
  if (!Array.isArray(items)) return [];
  return items.flatMap((item) => {
    if (!item || typeof item !== "object" || Array.isArray(item)) return [];
    const name = typeof item.player_name === "string" ? item.player_name : item.faab ? `$${item.faab}` : null;
    const id = (value: Json | undefined) => (typeof value === "number" ? value : null);
    return name ? [{ name, from: id(item.from_manager_id), to: id(item.to_manager_id) }] : [];
  });
}

/** "a $37 claim", but "an $8 claim" */
const claimText = (bid: number) => `${/^(8|11$|18$)/.test(`${bid}`) ? "an" : "a"} $${bid} claim`;

const timeOf = (move: HistoryMove) => (move.occurred_at ? Date.parse(move.occurred_at) : null);

/** A manager's pickups of the player, each with the move that ended it. */
const holdsOf = (moves: readonly HistoryMove[], managerId: number) =>
  moves.flatMap((got, index) =>
    got.to_manager_id === managerId
      ? [{ got, left: moves.slice(index + 1).find((move) => move.from_manager_id === managerId) ?? null }]
      : []
  );

/** Whether a manager had the player at some point between a week's first game and its last. */
const hadDuring = ({ got, left }: ReturnType<typeof holdsOf>[number], year: number, week: number) => {
  const { kickoff, over } = weekTimes(year, week);
  const from = timeOf(got);
  const to = left && timeOf(left);
  return (from === null ? (got.week ?? 0) <= week : from < over) && (!left || (to === null ? (left.week ?? 0) >= week : to >= kickoff));
};

/**
 * The saved weeks, without the benches of teams that got the player after the games.
 * Those are worth nothing: the player hadn't played, or the pickup couldn't have gone through.
 */
export function rosterWeeks({ year, weeks, moves }: Pick<HistoryInput, "year" | "weeks" | "moves">): HistoryWeek[] {
  return weeks.map((entry) => {
    const { managerId, week } = entry;
    if (managerId === null || entry.isStarter || entry.points) return entry;
    const { sunday, over } = weekTimes(year, week);
    const holds = holdsOf(moves, managerId);
    const isLate = holds.some(({ got }) => {
      const at = timeOf(got);
      return at !== null && at >= sunday && at < over + 7 * 86_400_000 && got.during_week !== week;
    });
    const hadBefore = holds.some((hold) => hadDuring(hold, year, week) && (timeOf(hold.got) ?? 0) < sunday);
    return isLate && !hadBefore ? { ...entry, managerId: null, joinedLaterId: managerId } : entry;
  });
}

const total = (weeks: readonly HistoryWeek[]) => weeks.reduce((sum, week) => sum + (week.points ?? 0), 0);

/** "52.3 points, 27.0 of them in Week 5, 1 start inferred" */
function startsDetail(weeks: readonly HistoryWeek[]) {
  const points = total(weeks);
  const best = weeks.reduce((top, week) => ((week.points ?? 0) > (top.points ?? 0) ? week : top));
  const inferred = weeks.filter((week) => week.isInferred).length;
  const standsOut = weeks.length > 2 && (best.points ?? 0) > (2 * points) / weeks.length;
  return [
    `${formatPoints(points)} points`,
    ...(standsOut ? [`${formatPoints(best.points ?? 0)} of them in Week ${best.week}`] : []),
    ...(inferred ? [`${count(inferred, "start")} inferred`] : []),
  ].join(", ");
}

/** When a move came, or just before its filed week if it has no time. The draft came before everything. */
const orderOf = (move: HistoryMove, year: number) =>
  timeOf(move) ?? (move.week === null ? -Infinity : weekTimes(year, move.week).kickoff - 1);

/** The last move before a week's Sunday games, or -1. */
const lastMoveBefore = ({ year, moves }: HistoryInput, week: number) =>
  moves.filter((move) => orderOf(move, year) < weekTimes(year, week).sunday).length - 1;

/** The move that gave a week's manager the player, or null when none is saved. */
function pickupFor({ year, moves }: HistoryInput, { managerId, week }: HistoryWeek): HistoryMove | null {
  if (managerId === null) return null;
  const { kickoff, sunday } = weekTimes(year, week);
  const holds = holdsOf(moves, managerId).filter((hold) => hadDuring(hold, year, week));
  // Dropped after the week began and added back after Sunday's games began: the first pickup's week.
  const later = holds.filter(({ got }, index) => {
    const before = holds[index - 1]?.left;
    return !before || orderOf(got, year) < sunday || orderOf(before, year) < kickoff;
  });
  return later[later.length - 1]?.got ?? null;
}

function moveLines(input: HistoryInput) {
  const { year, weeks, moves, totalWeeks, position, name } = input;
  const him = themOrHim(position);
  const hadPlayer = new Set<number>();
  /** Starts the pickup lines already describe. */
  const told = new Set<number>();
  const holds = (managerId: number, week: number) =>
    weeks.find((entry) => entry.week === week && entry.managerId === managerId);

  /** Whether a start came from this pickup, and not from another by the same manager around that week. */
  const isFrom = (move: HistoryMove, entry: HistoryWeek) => {
    if (pickupFor(input, entry) !== move) return false;
    const { kickoff } = weekTimes(year, entry.week);
    const others = moves.filter((other) => other !== move && other.type !== "draft");
    if (timeOf(move) === null) return !others.some((other) => other.to_manager_id === move.to_manager_id);
    return !others.some((other) => {
      const at = orderOf(other, year);
      return other.from_manager_id === move.to_manager_id && at >= kickoff && at <= orderOf(move, year);
    });
  };

  const lines = moves.map((move, index): PlacedLine | null => {
    const { type, from_manager_id: from, to_manager_id: to } = move;
    const timing = moveTiming({ year, filedWeek: move.week, occurredAt: move.occurred_at, duringWeek: move.during_week });
    const week = timing.week ?? 0;
    const items = movedItems(move.also_moved);
    const when = moveWhen(timing, totalWeeks);
    const place = (line: HistoryLine): PlacedLine => ({ ...line, after: index, week: 0 });
    const isReturn = to !== null && (hadPlayer.has(to) || weeks.some((entry) => entry.managerId === to && entry.week < week));
    if (from !== null) hadPlayer.add(from);
    if (to !== null) hadPlayer.add(to);

    if (type === "draft") {
      if (to === null) return null;
      return place({ when: "Draft", title: `${name(to)} takes ${him} in round ${move.draft_round}`, detail: `Pick ${move.draft_pick}` });
    }

    if (from !== null && to !== null) {
      const along = items.filter((item) => item.from === from && item.to === to).map((item) => item.name);
      const back = items.filter((item) => item.from === to && item.to === from).map((item) => item.name);
      const detail = [
        ...(along.length ? [`With ${listText(along)}`] : []),
        ...(back.length ? [`${along.length ? "for" : "For"} ${listText(back)}`] : []),
      ].join(", ");
      const title =
        type === "trade" ? `${name(from)} trades ${him} to ${name(to)}` : `Moves from ${name(from)} to ${name(to)}`;
      return place({ when, title, detail: detail || null });
    }
    if (from !== null) {
      const added = items.filter((item) => item.to === from && item.from === null).map((item) => item.name);
      const claim = type === "waiver" && move.bid ? `, ${claimText(move.bid)}` : "";
      const title =
        type === "commissioner" ? `The commissioner takes ${him} off ${name(from)}'s team` : `${name(from)} drops ${him}`;
      return place({ when, title, detail: added.length ? `Made room for ${listText(added)}${claim}` : null });
    }
    if (to === null) return null;

    // Without a time, a claim may have run after its week's games, so the first week can be the next one.
    const firstWeek = holds(to, week) ?? (timing.kind === "filed" ? holds(to, week + 1) : undefined);
    const claim = type === "waiver" && move.bid ? `$${move.bid} claim` : null;
    let start: string | null = null;
    if (firstWeek?.isStarter && isFrom(move, firstWeek)) {
      told.add(firstWeek.week);
      start = `${claim ? "started" : "Started"} right away and scored ${formatPoints(firstWeek.points ?? 0)}`;
    }
    const title =
      type === "commissioner"
        ? `The commissioner adds ${him} to ${name(to)}'s team`
        : `${name(to)} picks ${him} ${isReturn ? "back " : ""}up`;
    return place({ when, title, detail: [claim, start].filter(Boolean).join(", ") || null });
  });
  return { lines: lines.filter((line): line is PlacedLine => line !== null), told };
}

/** `after` is the last move before the stint's first games, which is its pickup unless the player was moved by mistake. */
type Stint = { managerId: number; after: number; pickup: HistoryMove | null; weeks: HistoryWeek[] };

/** The saved weeks by manager and by the move that gave them the player, so no line runs past a drop. */
function stintsOf(input: HistoryInput): Stint[] {
  const stints: Stint[] = [];
  const { moves, rostersKnown } = input;
  for (const entry of input.weeks) {
    const { managerId, week } = entry;
    if (managerId === null) continue;
    const pickup = rostersKnown ? pickupFor(input, entry) : null;
    const last = rostersKnown ? lastMoveBefore(input, week) : moves.length;
    const got = pickup ? moves.indexOf(pickup) : -1;
    const left = moves.findIndex((move, index) => index > got && move.from_manager_id === managerId);
    const after = pickup ? Math.max(got, left < 0 ? last : Math.min(last, left - 1)) : last;
    const stint = stints.find((other) => other.managerId === managerId && other.pickup === pickup && (pickup || other.after === after));
    if (stint) stint.weeks.push(entry);
    else stints.push({ managerId, after, pickup, weeks: [entry] });
  }
  return stints;
}

function runsOf(weeks: readonly HistoryWeek[]) {
  const runs: HistoryWeek[][] = [];
  for (const start of weeks.filter((week) => week.isStarter)) {
    const run = runs[runs.length - 1];
    if (run && start.week === run[run.length - 1].week + 1) run.push(start);
    else runs.push([start]);
  }
  return runs;
}

/** Each stint's runs of starts in back-to-back weeks. Managers with only single starts, or none, get one line a stint. */
function startLines({ moves, rostersKnown, name }: HistoryInput, stints: readonly Stint[], told: ReadonlySet<number>): PlacedLine[] {
  const longestRun = new Map<number, number>();
  for (const { managerId, weeks } of stints) {
    longestRun.set(managerId, Math.max(longestRun.get(managerId) ?? 0, ...runsOf(weeks).map((run) => run.length)));
  }
  const hasOneManager = new Set(stints.map((stint) => stint.managerId)).size === 1;
  return stints.flatMap(({ managerId, after, weeks: held }): PlacedLine[] => {
    const starts = held.filter((week) => week.isStarter);
    const whose = !hasOneManager || !rostersKnown || !moves.length ? ` for ${name(managerId)}` : "";

    if (!starts.length) {
      if (longestRun.get(managerId)) return [];
      return [
        {
          after,
          week: held[0].week,
          when: weekRanges(held.map((week) => week.week)),
          title: `Never starts for ${name(managerId)}`,
          detail: `${formatPoints(total(held))} points on the bench`,
        },
      ];
    }
    const long = runsOf(held).filter((run) => run.length > 1);
    if (long.length) {
      return long.map((run) => ({
        after,
        week: run[0].week,
        when: weekRanges(run.map((week) => week.week)),
        title: `Starts ${numberWord(run.length)} straight${whose}`,
        detail: startsDetail(run),
      }));
    }
    if ((longestRun.get(managerId) ?? 0) > 1 || starts.every((start) => told.has(start.week))) return [];
    return [
      {
        after,
        week: starts[0].week,
        when: weekRanges(starts.map((week) => week.week)),
        title: `Starts ${starts.length === 1 ? "once" : `${numberWord(starts.length)} times`} for ${name(managerId)}`,
        detail: startsDetail(starts),
      },
    ];
  });
}

/** Stints when no move says how the manager got the player. */
function unrecordedLines({ weeks, moves, rostersKnown, name }: HistoryInput, stints: readonly Stint[]): PlacedLine[] {
  if (!rostersKnown) return [];
  return stints.flatMap(({ managerId, after, pickup, weeks: [first] }) => {
    if (pickup) return [];
    const isReturn =
      weeks.some((week) => week.managerId === managerId && week.week < first.week) ||
      moves.slice(0, after + 1).some((move) => [move.to_manager_id, move.from_manager_id].includes(managerId));
    return [
      {
        after,
        week: first.week - 0.3,
        when: `Week ${first.week}`,
        title: `${isReturn ? "Back on" : "On"} ${name(managerId)}'s roster`,
        detail: null,
      },
    ];
  });
}

/** Weeks with no saved lineup and no manager by the moves, split wherever someone had the player in between. */
function gapLines(input: HistoryInput): PlacedLine[] {
  const { weeks, moves, rostersKnown, lastWeek } = input;
  if (!rostersKnown) return [];
  const held = new Set(weeks.filter((week) => week.managerId !== null || week.joinedLaterId).map((week) => week.week));
  const gaps: { after: number; weeks: number[] }[] = [];
  for (let week = 1; week <= lastWeek; week++) {
    const after = lastMoveBefore(input, week);
    if (held.has(week) || (after >= 0 && moves[after].to_manager_id !== null)) continue;
    const gap = gaps[gaps.length - 1];
    if (gap?.after === after && gap.weeks[gap.weeks.length - 1] === week - 1) gap.weeks.push(week);
    else gaps.push({ after, weeks: [week] });
  }
  return gaps.map((gap) => ({ after: gap.after, week: gap.weeks[0], when: weekRanges(gap.weeks), title: "On nobody's roster", detail: null }));
}

function finalLine({ weeks, final, name }: HistoryInput, stints: readonly Stint[]): PlacedLine[] {
  const start = final && weeks.find((week) => week.week === final.week && week.isStarter);
  if (!final || !start || (start.managerId !== final.winnerId && start.managerId !== final.loserId)) return [];
  return [
    {
      after: stints.find((stint) => stint.weeks.includes(start))?.after ?? -1,
      week: final.week + 0.3,
      when: `Week ${final.week}`,
      title: `${formatPoints(start.points ?? 0)} points in the final`,
      detail: final.margin
        ? `${name(final.winnerId)} beat ${name(final.loserId)} by ${formatPoints(final.margin, 2)}`
        : `${name(final.winnerId)} beat ${name(final.loserId)}`,
    },
  ];
}

/**
 * A player's season in a few lines, using only what the draft, lineup and move
 * records say. Before 2018 that's the draft and who started them.
 */
export function playerHistory(season: HistoryInput): HistoryLine[] {
  const input = { ...season, weeks: rosterWeeks(season) };
  const { lines, told } = moveLines(input);
  const stints = stintsOf(input);
  return [
    ...lines,
    ...gapLines(input),
    ...unrecordedLines(input, stints),
    ...startLines(input, stints, told),
    ...finalLine(input, stints),
  ]
    .sort((a, b) => a.after - b.after || a.week - b.week)
    .map(({ when, title, detail }) => ({ when, title, detail }));
}
