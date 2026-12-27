// Pure translations from Sleeper's API responses to our rows. No network, no database.

/**
 * The league's Sleeper IDs, from the SLEEPER_IDS setting. They lead to members'
 * own Sleeper accounts and this repo is public, so never write them here.
 * {"managers": {"<Sleeper user ID>": <manager ID>}, "leagues": {"<year>": "<Sleeper league ID>"}}
 */
export function sleeperIds(text = process.env.SLEEPER_IDS) {
  if (!text) throw new Error("Set SLEEPER_IDS");
  const { managers, leagues } = JSON.parse(text);
  if (!managers || !leagues) throw new Error("SLEEPER_IDS needs managers and leagues");
  return { managers, leagues };
}

export const nflTeam = (code) => ({ OAK: "LV", LA: "LAR", STL: "LAR", SD: "LAC", WSH: "WAS", JAC: "JAX" })[code] ?? code ?? null;
export const position = (raw) => ({ DEF: "DST", FB: "RB" })[raw] ?? raw;

export function seasonFrom(league, winners, losers) {
  const { playoff_week_start: start, playoff_teams, last_scored_leg, trade_deadline } = league.settings;
  const rounds = Math.max(0, ...winners.map((g) => g.r));
  const totalWeeks = start - 1 + (rounds || 3);
  const status =
    league.status === "complete" ? "complete"
    : league.status === "post_season" ? "playoffs"
    : league.status === "in_season" ? ((last_scored_leg ?? 0) >= start - 1 ? "playoffs" : "regular_season")
    : "upcoming";
  // In the losers bracket Sleeper advances whoever loses, so its "winner" is
  // the team that lost the Toilet Bowl final.
  const final = (bracket) => (status === "complete" ? bracket.find((g) => g.p === 1)?.w ?? null : null);
  return {
    year: Number(league.season),
    status,
    current_week: status === "upcoming" ? null : Math.min(last_scored_leg ?? 0, totalWeeks),
    regular_season_weeks: start - 1,
    playoff_team_count: playoff_teams,
    total_weeks: totalWeeks,
    roster_slots: league.roster_positions.map((s) => (s === "DEF" ? "DST" : s)).concat(Array(league.settings.reserve_slots ?? 0).fill("IR")),
    // Type 2 is bidding. Sleeper stores week 99 when trades never close.
    waiver_budget: league.settings.waiver_type === 2 ? league.settings.waiver_budget : null,
    trade_deadline_week: trade_deadline && trade_deadline <= totalWeeks ? trade_deadline : null,
    champ_roster: final(winners),
    toilet_bowl_loser_roster: final(losers),
  };
}

const bracketTeams = (bracket) => new Set(bracket.flatMap((g) => [g.t1, g.t2]).filter(Number.isInteger));

/** Roster ID to seed: teams in the winners bracket first, then wins, then points. */
export function seedsFrom(rosters, winners) {
  const points = (r) => (r.settings.fpts ?? 0) + (r.settings.fpts_decimal ?? 0) / 100;
  const inBracket = bracketTeams(winners);
  const order = [...rosters].sort(
    (a, b) =>
      inBracket.has(b.roster_id) - inBracket.has(a.roster_id) ||
      (b.settings.wins ?? 0) - (a.settings.wins ?? 0) ||
      points(b) - points(a),
  );
  return new Map(order.map((r, i) => [r.roster_id, i + 1]));
}

/** Still alive for the title (or the Toilet Bowl), rather than a placement game. */
const onTitlePath = (slot) => slot.p === 1 || (slot.p == null && slot.t1_from?.l == null && slot.t2_from?.l == null);

/** Games for one week. Rosters are translated to managers by the caller. */
export function gamesFrom(week, matchups, { regularSeasonWeeks, winners, losers, seeds }) {
  const groups = new Map();
  for (const m of matchups) {
    const key = m.matchup_id ?? `bye-${m.roster_id}`;
    groups.set(key, [...(groups.get(key) ?? []), m]);
  }
  const round = week - regularSeasonWeeks;
  const inWinners = bracketTeams(winners);
  return [...groups.values()].map(([home, away]) => {
    const playoffs = round > 0;
    const isPlayoffs = playoffs && inWinners.has(home.roster_id);
    const slot = playoffs && away
      ? (isPlayoffs ? winners : losers).find(
          (g) => g.r === round && [g.t1, g.t2].includes(home.roster_id) && [g.t1, g.t2].includes(away.roster_id))
      : null;
    return {
      week,
      home: home.roster_id,
      away: away?.roster_id ?? null,
      home_score: home.points,
      away_score: away?.points ?? null,
      winner: !away || home.points === away.points ? null : home.points > away.points ? home.roster_id : away.roster_id,
      home_seed: playoffs ? seeds.get(home.roster_id) : null,
      away_seed: playoffs && away ? seeds.get(away.roster_id) : null,
      is_playoffs: isPlayoffs,
      is_toilet_bowl: playoffs && !isPlayoffs,
      is_winners_bracket: Boolean(slot && onTitlePath(slot)),
      is_bye_week: !away,
    };
  });
}

/** Highest and lowest score of the week, leaving out teams without an opponent. */
export function highPointFrom(games) {
  const scores = games
    .filter((g) => !g.is_bye_week)
    .flatMap((g) => [{ roster: g.home, points: g.home_score }, { roster: g.away, points: g.away_score }]);
  if (!scores.length) return null;
  return {
    high: scores.reduce((best, s) => (s.points > best.points ? s : best)),
    low: scores.reduce((worst, s) => (s.points < worst.points ? s : worst)),
  };
}

/** Everyone on a team in a week: starters in slot order, then the bench. */
export function lineupFrom(matchup, rosterPositions) {
  const slots = rosterPositions.filter((s) => s !== "BN");
  const starters = matchup.starters ?? [];
  const started = starters.flatMap((id, i) =>
    id === "0" ? [] : [{ sleeper_id: id, slot: position(slots[i] ?? null), is_starter: true, points: matchup.starters_points?.[i] ?? matchup.players_points?.[id] ?? 0 }]);
  const onField = new Set(starters);
  const bench = (matchup.players ?? [])
    .filter((id) => !onField.has(id))
    .map((id) => ({ sleeper_id: id, slot: "BN", is_starter: false, points: matchup.players_points?.[id] ?? 0 }));
  return [...started, ...bench];
}

export function transactionFrom(t) {
  const adds = t.adds ?? {}, drops = t.drops ?? {};
  const items = [...new Set([...Object.keys(adds), ...Object.keys(drops)])].map((id) => ({
    sleeper_id: id, faab: null, from: drops[id] ?? null, to: adds[id] ?? null,
  }));
  for (const b of t.waiver_budget ?? []) items.push({ sleeper_id: null, faab: b.amount, from: b.sender, to: b.receiver });
  if (!items.length) return null;
  return {
    week: t.leg,
    occurred_at: new Date(t.status_updated ?? t.created).toISOString(),
    source_id: `sleeper:${t.transaction_id}`,
    type: t.type,
    status: ["complete", "undone"].includes(t.status) ? t.status : "failed",
    bid: t.settings?.waiver_bid ?? null,
    items,
  };
}

/** Keeps trades we marked as undone that way. Sleeper still calls them complete. */
export function keepUndone(transactions, undoneSourceIds) {
  const undone = new Set(undoneSourceIds);
  return transactions.map((t) => (undone.has(`sleeper:${t.transaction_id}`) ? { ...t, status: "undone" } : t));
}

/** Completed trades and other completed moves per roster. */
export function moveCounts(transactions) {
  const trades = new Map(), moves = new Map();
  for (const t of transactions) {
    if (t.status !== "complete") continue;
    const into = t.type === "trade" ? trades : moves;
    if (t.type === "commissioner") continue;
    for (const roster of t.roster_ids ?? []) into.set(roster, (into.get(roster) ?? 0) + 1);
  }
  return { trades, moves };
}
