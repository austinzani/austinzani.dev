/** "Weeks 1-5, 9-12" from a list of week numbers, "Week 12" for one, "" for none. */
export function weekRanges(weeks: readonly number[] | null | undefined): string {
  const sorted = [...new Set(weeks ?? [])].sort((a, b) => a - b);
  if (!sorted.length) return "";

  const ranges: [first: number, last: number][] = [];
  for (const week of sorted) {
    const current = ranges[ranges.length - 1];
    if (current && week === current[1] + 1) current[1] = week;
    else ranges.push([week, week]);
  }

  const text = ranges.map(([first, last]) => (first === last ? `${first}` : `${first}-${last}`));
  return `${sorted.length === 1 ? "Week" : "Weeks"} ${text.join(", ")}`;
}

/** Stops a line breaking inside "11-12" or "Week 5". */
export const keepWeeksWhole = (text: string) =>
  text.replace(/(\d)-(?=\d)/g, "$1\u2060-\u2060").replace(/(Weeks?) (?=\d)/g, "$1\u00a0");
