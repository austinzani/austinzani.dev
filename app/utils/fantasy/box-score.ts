import type { Database } from "../../../db_types";

export type BoxRow = Pick<
  Database["public"]["Functions"]["matchup_box_score"]["Returns"][number],
  | "manager_id_out" | "player_id" | "player_name" | "position" | "slot" | "is_starter" | "points" | "headshot_path"
  | "certainty" | "options" | "nfl_team" | "season_points" | "finish" | "stats"
>;

export type BoxPlayer = {
  id: number;
  name: string;
  position: string;
  headshotPath: string | null;
  nflTeam: string | null;
  points: number;
  /** Null when the player has no stats that season. */
  seasonPoints: number | null;
  finish: number | null;
  /** "14 car, 43 yd; 5 rec, 33 yd, 1 TD" */
  statLine: string;
  certainty: "confirmed" | "inferred" | "less_certain";
};

export type Starter =
  /** isSpotGuess: someone had to fill this spot out of position, and it may have been a teammate. */
  | { kind: "player"; player: BoxPlayer; isSpotGuess: boolean }
  | { kind: "unknown"; possibleNames: string[] };
/** Null when the lineup spot was left empty. */
export type LineupSpot = { slot: string; starter: Starter | null };
export type Lineup = { spots: LineupSpot[]; bench: BoxPlayer[] };

const slotOrder = ["QB", "RB", "WR", "TE", "RB/WR", "FLEX", "K", "DST"];
const orderOf = (slot: string) => (slotOrder.indexOf(slot) + 1 || slotOrder.length + 1);

/** The most possible names an unknown starter lists. */
const MAX_NAMES = 3;

type Option = { name: string; playerId: number };

function optionsOf(row: BoxRow): Option[] {
  if (!Array.isArray(row.options)) return [];
  return row.options.flatMap((option) =>
    option && typeof option === "object" && !Array.isArray(option) &&
    typeof option.name === "string" && typeof option.player_id === "number"
      ? [{ name: option.name, playerId: option.player_id }]
      : []
  );
}

/** Ids of everyone listed as a possible starter, to look up their positions. */
export const optionPlayerIds = (rows: readonly BoxRow[]) => [
  ...new Set(rows.flatMap((row) => optionsOf(row).map((option) => option.playerId))),
];

/**
 * Shares out the lists of possible names among the spots with unknown starters.
 * Where one lineup is missing several, some lists were saved against the wrong
 * starter (kickers for an RB), so this picks the split that fits the most names.
 */
function shareOutNames(lists: readonly Option[][], slots: readonly string[], positions: ReadonlyMap<number, string>) {
  const fitting = (list: Option[], slot: string) =>
    list.filter((option) => slotTakes(slot, positions.get(option.playerId) ?? ""));
  type Split = { fits: number; lists: Map<number, Option[]> };
  const bestSplit = (listIndex: number, open: readonly number[]): Split => {
    if (listIndex === lists.length || !open.length) return { fits: 0, lists: new Map() };
    let best: Split | null = null;
    for (const slotIndex of open) {
      const names = fitting(lists[listIndex], slots[slotIndex]);
      const rest = bestSplit(listIndex + 1, open.filter((other) => other !== slotIndex));
      const fits = names.length + rest.fits;
      if (!best || fits > best.fits) best = { fits, lists: new Map(rest.lists).set(slotIndex, names) };
    }
    return best ?? { fits: 0, lists: new Map() };
  };
  const split = bestSplit(0, slots.map((_, index) => index));
  return slots.map((_, index) => (split.lists.get(index) ?? []).slice(0, MAX_NAMES).map((option) => option.name));
}

type Stats = Record<string, number | undefined>;

/** What a player did in the game. Kickers and defenses have none. */
export function statLine(stats: BoxRow["stats"]) {
  const values = (stats && typeof stats === "object" && !Array.isArray(stats) ? stats : {}) as Stats;
  const of = (stat: string) => values[stat] ?? 0;
  const touchdowns = (stat: string) => (of(stat) ? `, ${of(stat)} TD` : "");
  return [
    of("pass_att") ? `${of("pass_yd")} pass yd, ${of("pass_td")} TD, ${of("pass_int")} INT` : "",
    of("rush_att") ? `${of("rush_att")} car, ${of("rush_yd")} yd${touchdowns("rush_td")}` : "",
    of("rec") ? `${of("rec")} rec, ${of("rec_yd")} yd${touchdowns("rec_td")}` : "",
  ]
    .filter(Boolean)
    .join("; ");
}

const readPlayer = (row: BoxRow): BoxPlayer => ({
  id: row.player_id,
  name: row.player_name,
  position: row.position,
  headshotPath: row.headshot_path,
  nflTeam: row.nfl_team,
  points: row.points ?? 0,
  seasonPoints: row.season_points,
  finish: row.finish,
  statLine: statLine(row.stats),
  certainty: row.certainty === "inferred" || row.certainty === "less_certain" ? row.certainty : "confirmed",
});

const slotTakes = (slot: string, position: string) => {
  const allowed = slot === "FLEX" ? ["RB", "WR", "TE"] : slot.split("/");
  return position.split("/").some((part) => allowed.includes(part));
};
const statOf = (row: BoxRow, stat: string) => {
  const stats = row.stats;
  const value = stats && typeof stats === "object" && !Array.isArray(stats) ? stats[stat] : 0;
  return typeof value === "number" ? value : 0;
};

/**
 * Receivers who must have started at RB, because the lineup has too few RBs.
 * ESPN let some players fill either spot. The one with the most carries goes there.
 */
function receiversAtRunningBack(starters: readonly BoxRow[], slots: readonly string[]) {
  if (starters.length < slots.length || starters.some((row) => row.slot)) return [];
  const isRunningBack = (row: BoxRow) => (row.position ?? "").split("/").includes("RB");
  const needed = slots.filter((slot) => slot === "RB").length - starters.filter(isRunningBack).length;
  return starters
    .filter((row) => row.position === "WR" && statOf(row, "rush_att"))
    .sort((a, b) => statOf(b, "rush_att") - statOf(a, "rush_att"))
    .slice(0, Math.max(needed, 0));
}

const isFlex = (slot: string) => slot === "FLEX" || slot.includes("/");

/**
 * One manager's lineup from the box score. Before 2018 ESPN's records don't say
 * which slot a starter was in, so they go by position, and the extra RB, WR or
 * TE goes in the flex spot.
 */
export function readLineup(
  rows: readonly BoxRow[],
  managerId: number,
  rosterSlots: readonly string[],
  positions: ReadonlyMap<number, string>
): Lineup {
  const own = rows.filter((row) => row.manager_id_out === managerId);
  const starters = own.filter((row) => row.is_starter);
  const slots = rosterSlots
    .filter((slot) => slot !== "BN" && slot !== "IR")
    .sort((a, b) => orderOf(a) - orderOf(b));
  const spots: LineupSpot[] = starters.length ? slots.map((slot) => ({ slot, starter: null })) : [];
  const atRunningBack = receiversAtRunningBack(starters, slots);
  const toStarter = (row: BoxRow): Starter =>
    row.player_id === null
      ? { kind: "unknown", possibleNames: [] }
      : { kind: "player", player: readPlayer(row), isSpotGuess: atRunningBack.includes(row) };
  const positionOf = (row: BoxRow) => (atRunningBack.includes(row) ? "RB" : row.position ?? "");
  // Fewest choices first, then points, so the flex spot gets whoever is left.
  const choices = (row: BoxRow) => (row.slot ? 0 : positionOf(row).split("/").length);
  const ordered = [...starters].sort(
    (a, b) => choices(a) - choices(b) || (a.slot && b.slot ? 0 : (b.points ?? -Infinity) - (a.points ?? -Infinity) || 0)
  );
  for (const row of ordered) {
    const empty = spots.filter((spot) => !spot.starter);
    const spot = row.slot
      ? empty.find(({ slot }) => slot === row.slot)
      : empty.find(({ slot }) => !isFlex(slot) && slotTakes(slot, positionOf(row))) ??
        empty.find(({ slot }) => slotTakes(slot, positionOf(row)));
    if (spot) spot.starter = toStarter(row);
    else spots.push({ slot: row.slot ?? row.position, starter: toStarter(row) });
  }

  const unknown = spots.filter((spot) => spot.starter?.kind === "unknown");
  const lists = starters.map((row) => (row.player_id === null ? optionsOf(row) : [])).filter((list) => list.length);
  const names = shareOutNames(lists, unknown.map((spot) => spot.slot), positions);
  unknown.forEach((spot, index) => {
    spot.starter = { kind: "unknown", possibleNames: names[index] };
  });

  return {
    spots,
    bench: own
      .filter((row) => !row.is_starter && row.player_id !== null)
      .map(readPlayer)
      .sort((a, b) => b.points - a.points),
  };
}

const spotPoints = (spot: LineupSpot | undefined) =>
  spot?.starter?.kind === "player" ? spot.starter.player.points : null;

/** Two lineups side by side. No side wins a row with an unknown starter in it. */
export function pairLineups(home: Lineup, away: Lineup) {
  const length = Math.max(home.spots.length, away.spots.length);
  return Array.from({ length }, (_, index) => {
    const [left, right] = [home.spots[index], away.spots[index]];
    const isUnknown = [left, right].some((spot) => !spot || spot.starter?.kind === "unknown");
    const [a, b] = [spotPoints(left) ?? 0, spotPoints(right) ?? 0];
    return {
      slot: (left ?? right).slot,
      home: left?.starter ?? null,
      away: right?.starter ?? null,
      winner: isUnknown || a === b ? null : a > b ? ("home" as const) : ("away" as const),
    };
  });
}

/** The flex spot, when it holds the lowest scorer of everyone at that player's position. */
function lowestScorerSlot({ spots }: Lineup) {
  const flex = spots.find(({ slot }) => isFlex(slot));
  if (flex?.starter?.kind !== "player") return null;
  const { position, points } = flex.starter.player;
  const isLowest = spots.every(
    ({ starter }) => starter?.kind !== "player" || starter.player.position !== position || starter.player.points >= points
  );
  return isLowest ? flex.slot : null;
}

/** What the reader should know about how sure the lineups are. Only says what applies to these ones. */
export function lineupNotes(teams: readonly { name: string; lineup: Lineup }[], hasSlots: boolean): string[] {
  const played = teams.filter(({ lineup }) => lineup.spots.length);
  const starters = played.flatMap(({ lineup }) => lineup.spots.flatMap(({ starter }) => (starter ? [starter] : [])));
  const notes: string[] = [];

  if (played.length && !hasSlots) {
    const isGuess = (starter: Starter | null) => starter?.kind === "player" && starter.isSpotGuess;
    const guessed = played.filter(({ lineup }) => lineup.spots.some(({ starter }) => isGuess(starter)));
    notes.push(
      `Before 2018 ESPN's records don't say which spot each starter filled, so ${
        guessed.length ? "most" : "they"
      } are placed by position.`,
      ...guessed.map(
        ({ name }) =>
          `One of ${name}'s receivers must have started at RB. We don't know which, so the one with the most carries is shown there.`
      )
    );
    const lowest = played.flatMap(({ name, lineup }) => {
      const slot = lowestScorerSlot(lineup);
      return slot ? [{ name, slot }] : [];
    });
    if (lowest.length) {
      const whose = lowest.length === played.length ? "The" : `${lowest[0].name}'s`;
      notes.push(`${whose} ${lowest[0].slot} spot shows the extra player with the fewest points.`);
    }
  }
  if (starters.some((starter) => starter.kind === "player" && starter.player.certainty !== "confirmed")) {
    notes.push("ESPN's records leave out some starters. The ones marked inferred are worked out from the missing points.");
  }
  if (starters.some((starter) => starter.kind === "unknown")) {
    notes.push("Nobody is credited where the starter is unknown.");
  }
  return notes;
}
