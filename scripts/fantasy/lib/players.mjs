// One player per NFL career. Sources disagree about IDs, so every ID match
// must also agree on the name or the birthdate.
import { nflTeam, position } from "./sleeper.mjs";

export const POSITIONS = new Set(["QB", "RB", "WR", "TE", "K", "DST"]);

// ESPN numbers defenses -16001 to -16034.
export const ESPN_DEFENSE = Object.fromEntries(
  "ATL BUF CHI CIN CLE DAL DEN DET GB TEN IND KC LV LAR MIA MIN NE NO NYG NYJ PHI ARI PIT LAC SF SEA TB WAS CAR JAX x x BAL HOU"
    .split(" ").flatMap((code, i) => (code === "x" ? [] : [[code, -16001 - i]])));

export const normalName = (name) =>
  (name ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
    .replace(/[^a-z0-9 ]/g, "").replace(/\s+(jr|sr|ii|iii|iv|v)$/, "").replace(/\s+/g, " ").trim();
const lastName = (name) => normalName(name).split(" ").at(-1);

/** Do two records with the same ID really describe one person? */
export const samePerson = (a, b) =>
  normalName(a.name) === normalName(b.name) ||
  (Boolean(a.birth_date) && a.birth_date === b.birth_date) ||
  (lastName(a.name) === lastName(b.name) && !(a.birth_date && b.birth_date));

// Players who changed their name between ESPN's records and the NFL's.
const FORMER_NAMES = { "robby anderson": "robbie chosen", "chad ochocinco": "chad johnson" };
const DAY = 86_400_000;
const closeBirthdates = (a, b) => Math.abs(Date.parse(a) - Date.parse(b)) < 400 * DAY;

const groupBy = (rows, key) => {
  const map = new Map();
  for (const row of rows) {
    const k = key(row);
    if (k) map.set(k, [...(map.get(k) ?? []), row]);
  }
  return map;
};

/** Sleeper's player dump to { sleeper_id, gsis_id, espn_id, name, position, birth_date }. */
export function sleeperDirectory(dump) {
  return new Map(Object.entries(dump).map(([id, p]) => {
    const isDefense = p.position === "DEF";
    return [id, {
      sleeper_id: id,
      gsis_id: p.gsis_id?.trim() || null,
      espn_id: isDefense ? ESPN_DEFENSE[nflTeam(id)] : p.espn_id ? Number(p.espn_id) : null,
      name: isDefense ? `${p.last_name} D/ST` : p.full_name ?? `${p.first_name} ${p.last_name}`,
      position: position(POSITIONS.has(position(p.position)) ? p.position : p.fantasy_positions?.find((x) => POSITIONS.has(position(x))) ?? p.position),
      birth_date: p.birth_date || null,
    }];
  }));
}

/** nflverse players.csv rows (already parsed) to the same shape. */
export const nflDirectory = (rows) => rows.map((r) => ({
  gsis_id: r.gsis_id, espn_id: r.espn_id ? Number(r.espn_id) : null, name: r.display_name,
  position: position(r.position), birth_date: r.birth_date || null, last_season: Number(r.last_season) || null,
})).filter((r) => r.gsis_id);

/** Finds the NFL record for a player from ESPN or Sleeper. */
export function nflMatcher(nfl) {
  const byGsis = new Map(nfl.map((r) => [r.gsis_id, r]));
  const byEspn = new Map(nfl.filter((r) => r.espn_id).map((r) => [r.espn_id, r]));
  const byName = groupBy(nfl, (r) => normalName(r.name));
  const byBirth = groupBy(nfl, (r) => r.birth_date && `${r.birth_date} ${r.position} ${lastName(r.name)}`);
  return (raw) => {
    const p = { ...raw, name: FORMER_NAMES[normalName(raw.name)] ?? raw.name };
    if (p.position === "DST") return { nfl: null, method: "team defense" };
    const g = p.gsis_id && byGsis.get(p.gsis_id);
    if (g && samePerson(p, g)) return { nfl: g, method: "NFL ID" };
    const e = p.espn_id && byEspn.get(p.espn_id);
    if (e && samePerson(p, e)) return { nfl: e, method: "ESPN ID" };
    const named = byName.get(normalName(p.name)) ?? [];
    const born = p.birth_date ? named.filter((r) => r.birth_date === p.birth_date) : [];
    if (born.length === 1) return { nfl: born[0], method: "name and birthdate" };
    // Mitch and Mitchell: same birthdate, last name and position.
    const nickname = byBirth.get(`${p.birth_date} ${p.position} ${lastName(p.name)}`) ?? [];
    if (nickname.length === 1) return { nfl: nickname[0], method: "birthdate, last name and position" };
    const played = named.filter((r) => r.position === p.position || (p.position === "K" && r.position === "P"));
    if (played.length === 1 && !(p.birth_date && played[0].birth_date)) return { nfl: played[0], method: "name and position" };
    // Sources often have a digit wrong in a birthdate.
    if (played.length === 1 && closeBirthdates(p.birth_date, played[0].birth_date)) return { nfl: played[0], method: "name, position and close birthdate" };
    return { nfl: null, method: null, candidates: [g, e, ...named].filter(Boolean).slice(0, 5) };
  };
}
