// Pure translations from ESPN's 2018 API responses to our rows. No network, no database.

const SLOTS = { 0: "QB", 2: "RB", 4: "WR", 6: "TE", 16: "DST", 17: "K", 20: "BN", 21: "IR", 23: "FLEX" };
const POSITIONS = { 1: "QB", 2: "RB", 3: "WR", 4: "TE", 5: "K", 16: "DST" };
const SLOT_ORDER = [0, 2, 4, 6, 23, 16, 17, 20, 21];
const slot = (id) => {
  if (!SLOTS[id]) throw new Error(`Unknown ESPN lineup slot ${id}`);
  return SLOTS[id];
};
const round = (n) => Math.round(n * 100) / 100;

export const rosterSlots = (settings) =>
  SLOT_ORDER.flatMap((id) => Array(settings.rosterSettings.lineupSlotCounts[id] ?? 0).fill(slot(id)));

export function playerFrom({ player }) {
  const position = POSITIONS[player.defaultPositionId];
  if (!position) throw new Error(`Unknown ESPN position ${player.defaultPositionId} for ${player.fullName}`);
  return { espn_id: player.id, name: player.fullName, position };
}

/** One row per team in a week's games, with everyone on its roster. */
export function teamWeeksFrom(week, schedule) {
  return schedule.filter((g) => g.matchupPeriodId === week).flatMap((g) => [g.home, g.away]).filter(Boolean).map((side) => ({
    week, team: side.teamId, score: round(side.totalPoints),
    // Injured reserve counts as bench in a weekly lineup, as it does on Sleeper.
    entries: (side.rosterForCurrentScoringPeriod?.entries ?? []).map((e) => {
      const s = slot(e.lineupSlotId), is_starter = !["BN", "IR"].includes(s);
      return { player: playerFrom(e.playerPoolEntry), slot: is_starter ? s : "BN", is_starter, points: round(e.playerPoolEntry.appliedStatTotal) };
    }),
  }));
}

const TYPES = { WAIVER: "waiver", FREEAGENT: "free_agent", TRADE_UPHOLD: "trade" };

/**
 * A move that happened, or a claim that lost. ESPN also lists draft picks,
 * trade offers, acceptances and claims the manager withdrew: those are null.
 */
export function transactionFrom(t) {
  const type = TYPES[t.type];
  const status = t.status === "EXECUTED" ? "complete" : t.type === "WAIVER" && t.status.startsWith("FAILED") ? "failed" : null;
  if (!type || !status) return null;
  const team = (id) => (id > 0 ? id : null);
  const items = t.items.filter((i) => ["ADD", "DROP", "TRADE"].includes(i.type))
    .map((i) => ({ espn_id: i.playerId, from: team(i.fromTeamId), to: team(i.toTeamId) }));
  if (!items.length) return null;
  return {
    week: t.scoringPeriodId, source_id: `espn:${t.id}`, type, status, items,
    // On a finished move this is when it went through, not when it was asked for.
    occurred_at: new Date(t.proposedDate).toISOString(),
    bid: type === "waiver" ? t.bidAmount : null,
  };
}
