/** Colors and fonts shared by every card. Matches the site's paper + orange look. */
export const color = {
  ink: "#19130d",
  paper: "#fffaf0",
  accent: "#ff8200",
  accentInk: "#c26400",
  accentDeep: "#a35300",
  muted: "#5b5045",
  rule: "#d8c9b4",
  bar: "#cfc2ae",
  sumFill: "#f3ead9",
  night: "#15120f",
  nightPanel: "#262019",
  nightRow: "#211c17",
  nightLine: "#3a322a",
  nightText: "#f6efe3",
  nightMuted: "#b9aa96",
  nightAccent: "#ffa64d",
  ticket: "#0b0b0c",
} as const;

export const font = {
  serif: "Instrument Serif",
  sans: "Space Grotesk",
  mono: "IBM Plex Mono",
} as const;

export const SIZE = { width: 1200, height: 630 } as const;

/** Picks a font size from [maxLength, size] steps so long names still fit. */
export function fitSize(text: string, steps: Array<[number, number]>, smallest: number): number {
  for (const [maxLength, size] of steps) {
    if (text.length <= maxLength) return size;
  }
  return smallest;
}
