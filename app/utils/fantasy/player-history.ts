import type { Database, Json } from "../../../db_types";
import { formatPoints, listText, numberWord } from "./labels";
import { count } from "./league-home";
import { themOrHim } from "./player-page";
import { weekRanges } from "./week-ranges";

type StoredMove = Database["public"]["Functions"]["player_moves"]["Returns"][number];
/** The generated types miss that these can be null. */
export type HistoryMove = { type: string; also_moved: Json | null } & {
  [Column in "week" | "occurred_at" | "from_manager_id" | "to_manager_id" | "draft_round" | "draft_pick" | "bid"]: StoredMove[Column] | null;
};

export type HistoryWeek = {
  week: number;
  points: number | null;
  /** Null when nobody had the player, or nobody is known to have started them. */
  managerId: number | null;
  isStarter: boolean;
  isInferred: boolean;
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
  final: SeasonFinal | null;
  position: string;
  name: (managerId: number) => string;
};

export type HistoryLine = { when: string; title: string; detail: string | null };
/** at is a week, moved a little to put what happened before or after that week's games. */
type PlacedLine = HistoryLine & { at: number };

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

const hour = 3_600_000;

/**
 * Whether a move came before a week's first game, or before that Sunday's games. A
 * move filed under a week can run as late as the Wednesday after it. Week 1 starts the
 * Thursday after Labor Day. Null when the move has no time.
 */
function isBefore(move: HistoryMove, games: "first" | "sunday", year: number, week = move.week) {
  if (!move.occurred_at || week === null) return null;
  const laborDay = 1 + ((8 - new Date(Date.UTC(year, 8, 1)).getUTCDay()) % 7);
  // Noon UTC on Wednesday: after waivers run, and before the few Wednesday games.
  const first = Date.UTC(year, 8, laborDay + 2 + 7 * (week - 1), 12);
  return Date.parse(move.occurred_at) < (games === "first" ? first : first + 101 * hour);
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

function moveLines({ year, weeks, moves, position, name }: HistoryInput) {
  const him = themOrHim(position);
  const hadPlayer = new Set<number>();
  const lastHeld = new Map<number, number>();
  /** Starts the pickup lines already describe. */
  const told = new Set<number>();
  /** Weeks someone had the player for a while without having them in a saved lineup. */
  const passedThrough = new Set<number>();
  const holds = (managerId: number, week: number) =>
    weeks.find((entry) => entry.week === week && entry.managerId === managerId);

  // Two pickups by one manager around the same week: the lineups don't say which one a start came after.
  const isAmbiguous = (move: HistoryMove, week: number) =>
    moves.some(
      (other) =>
        other !== move &&
        other.to_manager_id === move.to_manager_id &&
        other.week !== null &&
        (other.week === week || other.week + 1 === week)
    );

  let at = 0;
  const lines = moves.map((move, index): PlacedLine | null => {
    const { type, from_manager_id: from, to_manager_id: to } = move;
    const week = move.week ?? 0;
    const items = movedItems(move.also_moved);
    const place = (line: HistoryLine, position: number): PlacedLine => {
      at = Math.max(at, position);
      return { ...line, at };
    };

    if (type === "draft") {
      if (to === null) return null;
      hadPlayer.add(to);
      return place(
        { when: "Draft", title: `${name(to)} takes ${him} in round ${move.draft_round}`, detail: `Pick ${move.draft_pick}` },
        0
      );
    }

    const isReturn = to !== null && (hadPlayer.has(to) || weeks.some((entry) => entry.managerId === to && entry.week < week));
    // A claim can run after that week's games, so the first week can be the next one.
    const firstWeek = to === null ? undefined : holds(to, week) ?? holds(to, week + 1);
    // Dropped and added back in one week: the lineup could be from before the drop.
    const mayBeEarlier = to !== null && firstWeek !== undefined && firstWeek.week <= (lastHeld.get(to) ?? 0);
    let leftAfter = week - 0.5;
    if (from !== null) {
      hadPlayer.add(from);
      const lastWeek = isBefore(move, "first", year) ? week - 1 : week;
      const held = weeks.filter((entry) => entry.managerId === from && entry.week <= lastWeek).map((entry) => entry.week);
      if (held.length) {
        lastHeld.set(from, Math.max(...held));
        leftAfter = Math.max(...held) + 0.4;
      }
      if (isBefore(move, "sunday", year) === false) passedThrough.add(week);
    }
    if (to !== null) {
      hadPlayer.add(to);
      if (!firstWeek) {
        const left = moves.slice(index + 1).find((later) => later.from_manager_id === to)?.week ?? week;
        for (let passed = week; passed <= left; passed++) passedThrough.add(passed);
      }
    }
    const arrives = (firstWeek?.week ?? week) - 0.4;
    const when = `Week ${week}`;

    if (from !== null && to !== null) {
      const along = items.filter((item) => item.from === from && item.to === to).map((item) => item.name);
      const back = items.filter((item) => item.from === to && item.to === from).map((item) => item.name);
      const detail = [
        ...(along.length ? [`With ${listText(along)}`] : []),
        ...(back.length ? [`${along.length ? "for" : "For"} ${listText(back)}`] : []),
      ].join(", ");
      const title =
        type === "trade" ? `${name(from)} trades ${him} to ${name(to)}` : `Moves from ${name(from)} to ${name(to)}`;
      return place({ when, title, detail: detail || null }, arrives);
    }
    if (from !== null) {
      const added = items.filter((item) => item.to === from && item.from === null).map((item) => item.name);
      const claim = type === "waiver" && move.bid ? `, ${claimText(move.bid)}` : "";
      const title =
        type === "commissioner" ? `The commissioner takes ${him} off ${name(from)}'s team` : `${name(from)} drops ${him}`;
      return place({ when, title, detail: added.length ? `Made room for ${listText(added)}${claim}` : null }, leftAfter);
    }
    if (to === null) return null;

    const claim = type === "waiver" && move.bid ? `$${move.bid} claim` : null;
    let start: string | null = null;
    if (firstWeek?.isStarter && !mayBeEarlier && !isAmbiguous(move, firstWeek.week)) {
      told.add(firstWeek.week);
      start = `${claim ? "started" : "Started"} right away and scored ${formatPoints(firstWeek.points ?? 0)}`;
    }
    const title =
      type === "commissioner"
        ? `The commissioner adds ${him} to ${name(to)}'s team`
        : `${name(to)} picks ${him} ${isReturn ? "back " : ""}up`;
    return place({ when, title, detail: [claim, start].filter(Boolean).join(", ") || null }, arrives);
  });
  return { lines: lines.filter((line): line is PlacedLine => line !== null), told, passedThrough };
}

/** Runs of starts in back-to-back weeks, and one line for a manager with only single starts or none. */
function startLines({ weeks, moves, rostersKnown, name }: HistoryInput, told: ReadonlySet<number>): PlacedLine[] {
  const managerIds = [...new Set(weeks.flatMap((week) => (week.managerId === null ? [] : [week.managerId])))];
  return managerIds.flatMap((managerId) => {
    const held = weeks.filter((week) => week.managerId === managerId);
    const starts = held.filter((week) => week.isStarter);
    const whose = managerIds.length > 1 || !rostersKnown || !moves.length ? ` for ${name(managerId)}` : "";

    if (!starts.length) {
      return [
        {
          at: held[held.length - 1].week + 0.1,
          when: weekRanges(held.map((week) => week.week)),
          title: `Never starts for ${name(managerId)}`,
          detail: `${formatPoints(total(held))} points on the bench`,
        },
      ];
    }
    const runs: HistoryWeek[][] = [];
    for (const start of starts) {
      const run = runs[runs.length - 1];
      if (run && start.week === run[run.length - 1].week + 1) run.push(start);
      else runs.push([start]);
    }
    const long = runs.filter((run) => run.length > 1);
    if (long.length) {
      return long.map((run) => ({
        at: run[0].week,
        when: weekRanges(run.map((week) => week.week)),
        title: `Starts ${numberWord(run.length)} straight${whose}`,
        detail: startsDetail(run),
      }));
    }
    if (starts.every((start) => told.has(start.week))) return [];
    return [
      {
        at: starts[0].week,
        when: weekRanges(starts.map((week) => week.week)),
        title: `Starts ${starts.length === 1 ? "once" : `${numberWord(starts.length)} times`} for ${name(managerId)}`,
        detail: startsDetail(starts),
      },
    ];
  });
}

/** Weeks a manager had the player when no move says they got them. */
function unrecordedLines({ year, weeks, moves, rostersKnown, name }: HistoryInput): PlacedLine[] {
  if (!rostersKnown) return [];
  const isRecorded = ({ managerId, week }: HistoryWeek) =>
    moves.some((move, index) => {
      if (move.to_manager_id !== managerId || (move.week ?? 0) > week) return false;
      const left = moves.slice(index + 1).find((later) => later.from_manager_id === managerId);
      // Someone dropped after a Thursday game is still in that week's lineup, and a trade can
      // go through weeks after the one it's filed under.
      return !left || !(isBefore(left, "first", year, week) ?? (left.week ?? 0) < week);
    });
  const held = weeks.filter((week) => week.managerId !== null);
  return held.flatMap((entry, index) => {
    const managerId = entry.managerId as number;
    if (isRecorded(entry)) return [];
    const before = held[index - 1];
    if (before?.managerId === managerId && !isRecorded(before)) return [];
    const isReturn =
      held.slice(0, index).some((week) => week.managerId === managerId) ||
      moves.some(
        (move) => (move.week ?? 0) <= entry.week && [move.to_manager_id, move.from_manager_id].includes(managerId)
      );
    return [
      {
        at: entry.week - 0.3,
        when: `Week ${entry.week}`,
        title: `${isReturn ? "Back on" : "On"} ${name(managerId)}'s roster`,
        detail: null,
      },
    ];
  });
}

function gapLines(
  { weeks, rostersKnown, lastWeek }: HistoryInput,
  passedThrough: ReadonlySet<number>
): PlacedLine[] {
  if (!rostersKnown) return [];
  const held = new Set(weeks.filter((week) => week.managerId !== null).map((week) => week.week));
  const gaps: number[][] = [];
  for (let week = 1; week <= lastWeek; week++) {
    if (held.has(week) || passedThrough.has(week)) continue;
    const gap = gaps[gaps.length - 1];
    if (gap && gap[gap.length - 1] === week - 1) gap.push(week);
    else gaps.push([week]);
  }
  return gaps.map((gap) => ({ at: gap[0], when: weekRanges(gap), title: "On nobody's roster", detail: null }));
}

function finalLine({ weeks, final, name }: HistoryInput): PlacedLine[] {
  const start = final && weeks.find((week) => week.week === final.week && week.isStarter);
  if (!final || !start || (start.managerId !== final.winnerId && start.managerId !== final.loserId)) return [];
  return [
    {
      at: final.week + 0.3,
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
export function playerHistory(input: HistoryInput): HistoryLine[] {
  const { lines, told, passedThrough } = moveLines(input);
  return [
    ...lines,
    ...gapLines(input, passedThrough),
    ...unrecordedLines(input),
    ...startLines(input, told),
    ...finalLine(input),
  ]
    .sort((a, b) => a.at - b.at)
    .map(({ when, title, detail }) => ({ when, title, detail }));
}
