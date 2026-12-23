import { insertAll, readAll, upsertAll, check } from "./db.mjs";
import { POSITIONS, nflMatcher } from "./players.mjs";
import { nflTeam } from "./sleeper.mjs";

/**
 * Looks players up by any ID and queues new ones, so each NFL player gets
 * exactly one row however many sources mention them.
 */
export class PlayerStore {
  constructor(existing, nfl, sleeper) {
    this.match = nflMatcher(nfl);
    this.rows = [];
    this.index = { sleeper_id: new Map(), espn_id: new Map(), gsis_id: new Map() };
    this.changed = new Set();
    this.reviews = [];
    this.sleeper = sleeper;
    for (const row of existing) this.#add(row);
    // Which Sleeper player goes with each NFL record, to link ESPN-era players.
    this.sleeperByGsis = new Map();
    this.sleeperByEspnDefense = new Map();
    for (const p of sleeper.values()) {
      if (!POSITIONS.has(p.position)) continue;
      if (p.position === "DST") { if (p.espn_id) this.sleeperByEspnDefense.set(p.espn_id, p); continue; }
      const { nfl: record } = this.match(p);
      if (record) this.sleeperByGsis.set(record.gsis_id, [...(this.sleeperByGsis.get(record.gsis_id) ?? []), p]);
    }
  }

  static async load(db, nfl, sleeper) {
    return new PlayerStore(await readAll(db, "player"), nfl, sleeper);
  }

  #add(row) {
    this.rows.push(row);
    this.#reindex(row);
    return row;
  }
  #reindex(row) {
    for (const key of ["sleeper_id", "espn_id", "gsis_id"]) if (row[key] != null) this.index[key].set(row[key], row);
  }
  #fill(row, values) {
    for (const [key, value] of Object.entries(values)) {
      if (value == null || row[key] != null) continue;
      if (this.index[key]?.has(value)) continue; // someone else already has this ID
      row[key] = value;
      if (row.id) this.changed.add(row);
    }
    this.#reindex(row);
    return row;
  }

  fromSleeper(rawId, fallback) {
    // Sleeper renames a defense's ID when the team moves: OAK is now LV.
    const id = /^[A-Z]+$/.test(rawId) ? nflTeam(rawId) : rawId;
    const known = this.index.sleeper_id.get(id);
    if (known) return known;
    const p = this.sleeper.get(id) ?? fallback;
    if (!p) throw new Error(`Sleeper player ${id} isn't in Sleeper's player list`);
    if (p.position === "DST") {
      const same = this.index.espn_id.get(p.espn_id);
      if (same) return this.#fill(same, { sleeper_id: id });
      return this.#add({ sleeper_id: id, espn_id: p.espn_id, gsis_id: null, name: p.name, position: "DST", birth_date: null, link_method: "team defense" });
    }
    const { nfl, method, candidates } = this.match(p);
    if (nfl) {
      const same = this.index.gsis_id.get(nfl.gsis_id) ?? (nfl.espn_id && this.index.espn_id.get(nfl.espn_id));
      if (same && same.sleeper_id && same.sleeper_id !== id) return this.#review(p, [same], "sleeper");
      if (same) return this.#fill(same, { sleeper_id: id, gsis_id: nfl.gsis_id, birth_date: nfl.birth_date ?? p.birth_date });
      return this.#add({
        sleeper_id: id, gsis_id: nfl.gsis_id, espn_id: nfl.espn_id && !this.index.espn_id.has(nfl.espn_id) ? nfl.espn_id : null,
        name: p.name, position: p.position, birth_date: nfl.birth_date ?? p.birth_date, link_method: method,
      });
    }
    return this.#review(p, candidates, "sleeper");
  }

  fromEspn({ espn_id, gsis_id, name, position }) {
    const known = (espn_id != null && this.index.espn_id.get(espn_id)) || (gsis_id && this.index.gsis_id.get(gsis_id));
    if (known) return this.#fill(known, { gsis_id, espn_id });
    if (position === "DST") {
      const s = this.sleeperByEspnDefense.get(espn_id);
      return this.#add({ sleeper_id: s?.sleeper_id ?? null, espn_id, gsis_id: null, name: s?.name ?? name, position, birth_date: null, link_method: "team defense" });
    }
    const { nfl, method } = this.match({ espn_id, gsis_id, name, position });
    const same = nfl && this.index.gsis_id.get(nfl.gsis_id);
    if (same) return this.#fill(same, { espn_id });
    const linked = (nfl && this.sleeperByGsis.get(nfl.gsis_id)) ?? [];
    const row = {
      sleeper_id: linked.length === 1 && !this.index.sleeper_id.has(linked[0].sleeper_id) ? linked[0].sleeper_id : null,
      gsis_id: nfl?.gsis_id ?? gsis_id ?? null, espn_id: espn_id ?? null,
      name: linked[0]?.name ?? name, position, birth_date: nfl?.birth_date ?? null, link_method: method ?? "ESPN only",
    };
    if (!nfl) this.reviews.push({ source: "espn", source_id: String(espn_id), name, candidates: [] });
    return this.#add(row);
  }

  #review(p, candidates = [], source) {
    this.reviews.push({
      source, source_id: p.sleeper_id, name: p.name,
      candidates: candidates.map((c) => ({ name: c.name, position: c.position, birth_date: c.birth_date ?? null, gsis_id: c.gsis_id ?? null })),
    });
    return this.#add({ sleeper_id: p.sleeper_id, gsis_id: null, espn_id: null, name: p.name, position: p.position, birth_date: p.birth_date, link_method: "not linked" });
  }

  get added() { return this.rows.filter((r) => !r.id); }

  /** Saves new and changed players, then gives every row its database ID. */
  async save(db) {
    const columns = ["gsis_id", "espn_id", "sleeper_id", "name", "position", "birth_date", "link_method"];
    const pick = (row) => Object.fromEntries(columns.map((c) => [c, row[c] ?? null]));
    const fresh = this.added;
    for (const saved of await insertAll(db, "player", fresh.map(pick), "id,gsis_id,espn_id,sleeper_id")) {
      const row = (saved.sleeper_id && this.index.sleeper_id.get(saved.sleeper_id)) ||
        (saved.gsis_id && this.index.gsis_id.get(saved.gsis_id)) || this.index.espn_id.get(saved.espn_id);
      row.id = saved.id;
    }
    const lost = fresh.filter((r) => !r.id);
    if (lost.length) throw new Error(`${lost.length} players saved without an ID, starting with ${lost[0].name}`);
    for (const row of this.changed)
      check("updating player", await db.from("player").update(pick(row)).eq("id", row.id));
    if (this.reviews.length)
      check("saving reviews", await db.from("player_link_review").upsert(this.reviews, { onConflict: "source,source_id", ignoreDuplicates: true }));
    this.changed.clear();
  }
}
