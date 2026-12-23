import { listText, sentenceCase } from "./labels";

type StoredRule = { stat: string; points: number };
type Rules = Record<string, number>;

type RuleText = {
  section: string;
  label: string;
  /** For a changed rule: "a shutout is worth 10 instead of 5". */
  one: string;
  /** For a new or dropped rule: "shutouts score 10". */
  many: string;
  /** Stats that share the line while they pay the same, and their own wording for when they don't. */
  stats: { stat: string; label?: string; one?: string; many?: string }[];
};

const rule = (
  section: string,
  stat: string,
  label: string,
  many: string,
  one = `a ${many.replace(/s$/, "")}`
): RuleText => ({ section, label, one, many, stats: [{ stat }] });

const RUSH_REC = "Rushing and receiving";

const RULES: RuleText[] = [
  rule("Passing", "pass_yd", "Yards", "passing yards"),
  rule("Passing", "pass_td", "Touchdown", "passing touchdowns"),
  rule("Passing", "pass_int", "Interception", "interceptions thrown", "an interception thrown"),
  rule("Passing", "pass_2pt", "2-point pass", "2-point passes", "a 2-point pass"),
  {
    section: RUSH_REC, label: "Yards", one: "rushing and receiving yards", many: "rushing and receiving yards",
    stats: [
      { stat: "rush_yd", label: "Rushing yards", many: "rushing yards" },
      { stat: "rec_yd", label: "Receiving yards", many: "receiving yards" },
    ],
  },
  rule(RUSH_REC, "rec", "Reception", "receptions"),
  {
    section: RUSH_REC, label: "Touchdown", one: "a rushing or receiving touchdown", many: "rushing and receiving touchdowns",
    stats: [
      { stat: "rush_td", label: "Rushing touchdown", one: "a rushing touchdown", many: "rushing touchdowns" },
      { stat: "rec_td", label: "Receiving touchdown", one: "a receiving touchdown", many: "receiving touchdowns" },
    ],
  },
  {
    section: RUSH_REC, label: "2-point play", one: "a 2-point play", many: "2-point plays",
    stats: [
      { stat: "rush_2pt", label: "2-point run", one: "a 2-point run", many: "2-point runs" },
      { stat: "rec_2pt", label: "2-point catch", one: "a 2-point catch", many: "2-point catches" },
    ],
  },
  rule(RUSH_REC, "fum_lost", "Fumble lost", "lost fumbles"),
  rule(RUSH_REC, "fum_rec_td", "Fumble recovery touchdown", "fumble recovery touchdowns"),
  {
    section: "Returns", label: "Kick and punt return yards", one: "return yards", many: "return yards",
    stats: [
      { stat: "kr_yd", label: "Kick return yards", many: "kick return yards" },
      { stat: "pr_yd", label: "Punt return yards", many: "punt return yards" },
    ],
  },
  rule("Returns", "st_td", "Return touchdown", "return touchdowns"),
  rule("Kicking", "fgm_yds", "Field goal", "field goals"),
  rule("Kicking", "fgm_0_39", "Field goal under 40 yards", "field goals under 40 yards", "a field goal under 40 yards"),
  rule("Kicking", "fgm_40_49", "Field goal, 40-49 yards", "field goals from 40-49 yards", "a field goal from 40-49 yards"),
  rule("Kicking", "fgm_50p", "Field goal, 50+ yards", "field goals from 50+ yards", "a field goal from 50+ yards"),
  rule("Kicking", "fgmiss", "Missed field goal", "missed field goals"),
  rule("Kicking", "xpm", "Extra point", "extra points", "an extra point"),
  rule("Kicking", "xpmiss", "Missed extra point", "missed extra points"),
  rule("Defense", "def_4_and_stop", "4th-down stop", "4th-down stops"),
  rule("Defense", "pts_allow_0", "Shutout", "shutouts"),
  rule("Defense", "sack", "Sack", "sacks"),
  rule("Defense", "def_int", "Interception", "interceptions caught", "an interception caught"),
  rule("Defense", "def_fum_rec", "Fumble recovery", "fumble recoveries", "a fumble recovery"),
  rule("Defense", "def_td", "Touchdown", "defensive touchdowns"),
  {
    section: "Defense", label: "Safety or blocked kick", one: "a safety or blocked kick", many: "safeties and blocked kicks",
    stats: [
      { stat: "safe", label: "Safety", one: "a safety", many: "safeties" },
      { stat: "blk_kick", label: "Blocked kick", one: "a blocked kick", many: "blocked kicks" },
    ],
  },
  {
    section: "Defense", label: "Special teams fumble forced or recovered",
    one: "a special teams fumble forced or recovered", many: "special teams fumbles forced or recovered",
    stats: [
      { stat: "st_ff", label: "Special teams forced fumble", one: "a special teams forced fumble", many: "special teams forced fumbles" },
      { stat: "st_fum_rec", label: "Special teams fumble recovery", one: "a special teams fumble recovery", many: "special teams fumble recoveries" },
    ],
  },
];

const BRACKET = /^(pts|yds)_allow_(\d+)(?:_(\d+)|p)$/;
const FULL_STEP = /^(.+_yd)_per_(\d+)$/;
const isYards = (stat: string) => /_yds?$/.test(stat);

const toRules = (stored: readonly StoredRule[]): Rules =>
  Object.fromEntries(stored.map(({ stat, points }) => [stat, Number(points)]).filter(([, points]) => points));

/** 0.04 is "1 per 25". */
const rate = (points: number) => `1 per ${Number((1 / points).toFixed(2))}`;

/** What a stat paid, including when only full steps of 10 or 25 yards counted. */
function valueText(rules: Rules, stat: string) {
  if (rules[stat] !== undefined) {
    if (!isYards(stat) || rules[stat] <= 0) return `${rules[stat]}`;
    return `${rate(rules[stat])}${stat === "fgm_yds" ? " yards" : ""}`;
  }
  const step = Object.keys(rules).find((key) => FULL_STEP.exec(key)?.[1] === stat);
  return step ? `${rules[step]} per full ${FULL_STEP.exec(step)?.[2]}` : undefined;
}

const wording = new Set(RULES.flatMap(({ stats }) => stats.map(({ stat }) => stat)));
const hasWording = (stat: string) => wording.has(FULL_STEP.exec(stat)?.[1] ?? stat) || BRACKET.test(stat);

function bracketItems(rules: Rules, kind: "pts" | "yds") {
  const unit = kind === "pts" ? "points" : "yards";
  return Object.keys(rules)
    .flatMap((stat) => {
      const [, statKind, low, high] = BRACKET.exec(stat) ?? [];
      return statKind === kind ? [{ low: Number(low), high, value: `${rules[stat]}` }] : [];
    })
    .sort((a, b) => a.low - b.low)
    .map(({ low, high, value }) => ({
      label:
        high === undefined ? `${low}+ ${unit} allowed`
        : low === 0 ? `Under ${Number(high) + 1} ${unit} allowed`
        : `${low}-${high} ${unit} allowed`,
      value,
    }));
}

export type RuleSection = { title: string; items: { label: string; value: string }[] };

/** One season's saved scoring, in page order. */
export function scoringSections(stored: readonly StoredRule[], hasKicker = true): RuleSection[] {
  const rules = toRules(stored);
  const sections = new Map<string, RuleSection["items"]>();
  const add = (title: string, items: RuleSection["items"]) => {
    if (items.length) sections.set(title, [...(sections.get(title) ?? []), ...items]);
  };

  for (const { section, label, stats } of RULES) {
    const values = stats.map(({ stat }) => valueText(rules, stat));
    if (values[0] !== undefined && values.every((value) => value === values[0])) {
      add(section, [{ label, value: values[0] }]);
    } else {
      add(section, stats.flatMap((stat, i) => {
        const value = values[i];
        return value === undefined ? [] : [{ label: stat.label ?? label, value }];
      }));
    }
  }
  add("Defense", [...bracketItems(rules, "pts"), ...bracketItems(rules, "yds")]);
  add("Other", Object.keys(rules).filter((stat) => !hasWording(stat))
    .map((stat) => ({ label: sentenceCase(stat.replace(/_/g, " ")), value: `${rules[stat]}` })));

  if (!hasKicker) sections.delete("Kicking");
  return [...sections].map(([title, items]) => ({ title, items }));
}

type Change = { kind: "new" | "changed" | "rate" | "dropped"; text: string };

function describeChange(text: { one: string; many: string }, stat: string, before?: number, after?: number): Change | null {
  if (before === after) return null;
  if (after === undefined) return { kind: "dropped", text: `${text.many} no longer score` };
  if (isYards(stat) && after > 0) {
    const points = `1 point per ${rate(after).slice("1 per ".length)}`;
    return before === undefined
      ? { kind: "new", text: `${text.many} score ${points}` }
      : { kind: "rate", text: `${text.many} ${after < before ? "dropped" : "rose"} to ${points}` };
  }
  if (before === undefined) {
    return { kind: "new", text: `${text.many} ${after < 0 ? `cost ${-after}` : `score ${after}`}` };
  }
  return { kind: "changed", text: `${text.one} is worth ${after} instead of ${before}` };
}

/** What changed in scoring from the season before, or null without rules for both. */
export function scoringChanges(
  year: number,
  stored: readonly StoredRule[],
  previousYear: number,
  previousStored: readonly StoredRule[]
): string | null {
  const after = toRules(stored);
  const before = toRules(previousStored);
  if (!Object.keys(after).length || !Object.keys(before).length) return null;

  const changes: Change[] = [];
  const handled = new Set<string>();
  const handle = (rules: Rules, matches: (stat: string) => boolean) =>
    Object.keys(rules).filter(matches).forEach((stat) => handled.add(stat));

  const byDistance = (stat: string) => /^fgm_\d/.test(stat);
  const distances = Object.keys(before).filter(byDistance);
  if (distances.length && after.fgm_yds) {
    const paid = distances.map((stat) => before[stat]).sort((a, b) => a - b).map(String);
    changes.push({
      kind: "changed",
      text: `field goals score 1 point per ${rate(after.fgm_yds).slice("1 per ".length)} yards instead of ${listText(paid).replace("and", "or")} by distance`,
    });
    handle(before, byDistance);
    handled.add("fgm_yds");
  }

  const fullSteps = Object.keys(before).filter((stat) => FULL_STEP.test(stat) && after[stat] === undefined);
  if (fullSteps.length) {
    changes.push({ kind: "changed", text: "yards score fractions of a point, not only full points" });
    fullSteps.forEach((stat) => handled.add(stat).add(FULL_STEP.exec(stat)?.[1] ?? stat));
  }

  for (const [kind, name] of [["pts", "points"], ["yds", "yards"]]) {
    const isBracket = (stat: string) => BRACKET.exec(stat)?.[1] === kind;
    const inBrackets = [...new Set([...Object.keys(before), ...Object.keys(after)])].filter(isBracket);
    if (inBrackets.some((stat) => before[stat] !== after[stat])) {
      changes.push({ kind: "changed", text: `the ${name} allowed brackets changed` });
    }
    inBrackets.forEach((stat) => handled.add(stat));
  }

  for (const { one, many, stats } of RULES) {
    const open = stats.filter(({ stat }) => !handled.has(stat));
    const isShared = stats.every(({ stat }) => before[stat] === before[stats[0].stat] && after[stat] === after[stats[0].stat]);
    for (const part of isShared ? open.slice(0, 1) : open) {
      const text = isShared ? { one, many } : { one: part.one ?? one, many: part.many ?? many };
      const change = describeChange(text, part.stat, before[part.stat], after[part.stat]);
      if (change) changes.push(change);
    }
  }
  for (const stat of new Set([...Object.keys(before), ...Object.keys(after)])) {
    if (hasWording(stat)) continue;
    const name = stat.replace(/_/g, " ");
    const change = describeChange({ one: name, many: name }, stat, before[stat], after[stat]);
    if (change) changes.push(change);
  }

  if (!changes.length) return `No scoring changes from ${previousYear}.`;
  const order: Change["kind"][] = ["new", "changed", "rate", "dropped"];
  const texts = order.flatMap((kind) => changes.filter((change) => change.kind === kind)).map(({ text }) => text);
  // Commas inside a clause make a bare "and" hard to read.
  return `New in ${year}: ${texts.length === 2 ? texts.join(", and ") : listText(texts)}.`;
}

/** "QB, 2 RB, 2 WR, TE, 2 FLEX, K, D/ST" */
export function startersText(slots: readonly string[]) {
  const counts = new Map<string, number>();
  for (const slot of slots) {
    if (slot !== "BN" && slot !== "IR") counts.set(slot, (counts.get(slot) ?? 0) + 1);
  }
  return [...counts]
    .map(([slot, total]) => `${total > 1 ? `${total} ` : ""}${slot === "DST" ? "D/ST" : slot}`)
    .join(", ");
}

/** "7, plus 1 injured reserve" */
export function benchText(slots: readonly string[]) {
  const total = (name: string) => slots.filter((slot) => slot === name).length;
  return `${total("BN")}${total("IR") ? `, plus ${total("IR")} injured reserve` : ""}`;
}
