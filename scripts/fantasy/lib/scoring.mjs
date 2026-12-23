// Scores one player_week row with one season's rules (season_scoring rows as
// { stat: points }). Three kinds of rule:
//   pass_yd            points per unit
//   pass_yd_per_25     points per whole 25 (2011-14 rounded yardage down)
//   pts_allow_14_20    points for landing in a band; _46p means 46 or more
const BAND = /^(pts_allow|yds_allow)_(\d+)(?:_(\d+)|(p))?$/;
const PER = /^(.+)_per_(\d+)$/;

export function scoreStats(stats, rules) {
  let total = 0;
  for (const [rule, points] of Object.entries(rules)) {
    const band = rule.match(BAND);
    if (band) {
      const value = stats[band[1]];
      if (value == null) continue;
      const low = Number(band[2]);
      const high = band[4] ? Infinity : Number(band[3] ?? band[2]);
      // Yards allowed can go negative, which still belongs in the lowest band.
      if ((value >= low || low === 0) && value <= high) total += points;
      continue;
    }
    const per = rule.match(PER);
    if (per) total += Math.trunc((stats[per[1]] ?? 0) / Number(per[2])) * points;
    else total += (stats[rule] ?? 0) * points;
  }
  return Math.round((total + Number.EPSILON) * 100) / 100;
}

// Sleeper's names for the stats and rules we keep.
const RENAMED = { int: "def_int", fum_rec: "def_fum_rec" };
const KEPT = new Set([
  "pass_yd", "pass_td", "pass_int", "pass_2pt", "rush_yd", "rush_td", "rush_2pt",
  "rec", "rec_yd", "rec_td", "rec_2pt", "fum_lost", "fum_rec_td",
  "fgm_yds", "fgmiss", "xpm", "xpmiss", "kr_yd", "pr_yd", "st_td", "st_ff", "st_fum_rec",
  "sack", "int", "fum_rec", "def_td", "safe", "blk_kick", "def_4_and_stop",
]);

/** Sleeper scoring_settings to our rules. Throws on a paid rule we don't track. */
export function rulesFromSleeper(settings) {
  const rules = {};
  for (const [key, raw] of Object.entries(settings)) {
    const points = Math.round(raw * 1000) / 1000;
    if (!points) continue;
    if (key === "yds_allow_0_100") rules.yds_allow_0_99 = points;
    else if (BAND.test(key)) rules[key] = points;
    else if (KEPT.has(key)) rules[RENAMED[key] ?? key] = points;
    else if (/^def_st_(td|ff|fum_rec)$/.test(key)) {
      // Defenses report these under their own name; we store both in st_*.
      if (points !== Math.round((settings[key.slice(4)] ?? 0) * 1000) / 1000)
        throw new Error(`${key} and ${key.slice(4)} pay differently; store them separately first`);
    } else throw new Error(`The league scores "${key}" (${points}), which player_week doesn't store yet`);
  }
  return rules;
}

/** One Sleeper stat line to player_week columns. Zeroes are left out. */
export function statsFromSleeper(s) {
  const sum = (...keys) => keys.reduce((n, key) => n + (s[key] ?? 0), 0);
  const row = {
    pass_att: s.pass_att, pass_cmp: s.pass_cmp, pass_yd: s.pass_yd, pass_td: s.pass_td,
    pass_int: s.pass_int, pass_2pt: s.pass_2pt,
    rush_att: s.rush_att, rush_yd: s.rush_yd, rush_td: s.rush_td, rush_2pt: s.rush_2pt,
    rec_tgt: s.rec_tgt, rec: s.rec, rec_yd: s.rec_yd, rec_td: s.rec_td, rec_2pt: s.rec_2pt,
    fum_lost: s.fum_lost, fum_rec_td: s.fum_rec_td,
    fgm_0_39: sum("fgm_0_19", "fgm_20_29", "fgm_30_39"), fgm_40_49: s.fgm_40_49, fgm_50p: s.fgm_50p,
    fgmiss: s.fgmiss, fgm_yds: s.fgm_yds, xpm: s.xpm, xpmiss: s.xpmiss,
    kr_yd: s.kr_yd, pr_yd: s.pr_yd,
    st_td: sum("st_td", "def_st_td"), st_ff: sum("st_ff", "def_st_ff"), st_fum_rec: sum("st_fum_rec", "def_st_fum_rec"),
    sack: s.sack, def_int: s.int, def_fum_rec: s.fum_rec, def_td: s.def_td, safe: s.safe,
    blk_kick: s.blk_kick, def_4_and_stop: s.def_4_and_stop,
  };
  const out = Object.fromEntries(Object.entries(row).filter(([, value]) => value));
  // Sleeper leaves out pts_allow for a shutout and only sets this flag.
  if (s.pts_allow_0) out.pts_allow = 0;
  if (s.pts_allow != null) out.pts_allow = s.pts_allow;
  if (s.yds_allow != null) out.yds_allow = s.yds_allow;
  return out;
}

export const STAT_COLUMNS = [
  "pass_att", "pass_cmp", "pass_yd", "pass_td", "pass_int", "pass_2pt",
  "rush_att", "rush_yd", "rush_td", "rush_2pt",
  "rec_tgt", "rec", "rec_yd", "rec_td", "rec_2pt", "fum_lost", "fum_rec_td",
  "fgm_0_39", "fgm_40_49", "fgm_50p", "fgmiss", "fgm_yds", "xpm", "xpmiss",
  "kr_yd", "pr_yd", "st_td", "st_ff", "st_fum_rec",
  "sack", "def_int", "def_fum_rec", "def_td", "safe", "blk_kick", "pts_allow", "yds_allow", "def_4_and_stop",
];

/** Every row needs the same keys for a bulk upsert. */
export const fullStats = (stats) => Object.fromEntries(STAT_COLUMNS.map((c) => [c, stats[c] ?? null]));
