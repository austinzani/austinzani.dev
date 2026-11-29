/**
 * Manager names on cards: first name only, plus last initial when two
 * managers share a first name ("Andrew F."). Never the full last name.
 */
export function firstName(fullName: string | null | undefined): string {
  const first = (fullName ?? "").trim().split(/\s+/)[0] ?? "";
  return first.charAt(0).toUpperCase() + first.slice(1);
}

export function shortNameLookup(allFullNames: Array<string | null | undefined>) {
  const counts = new Map<string, number>();
  for (const name of allFullNames) {
    const first = firstName(name).toLowerCase();
    if (first) counts.set(first, (counts.get(first) ?? 0) + 1);
  }
  return (fullName: string | null | undefined): string => {
    const first = firstName(fullName);
    if ((counts.get(first.toLowerCase()) ?? 0) < 2) return first;
    const last = (fullName ?? "").trim().split(/\s+/)[1] ?? "";
    return last ? `${first} ${last.charAt(0).toUpperCase()}.` : first;
  };
}

/** Stable id for a manager inside a week's matchups: "andrew-f". Used by ?game=. */
export function gameSlug(fullName: string | null | undefined): string {
  const [first = "", last = ""] = (fullName ?? "").trim().toLowerCase().split(/\s+/);
  return [first.replace(/[^a-z0-9]/g, ""), last.charAt(0)].filter(Boolean).join("-");
}
