export type CircleManager = {
  id: number;
  name: string;
  /** team.logo_path for the season on screen. */
  logoPath?: string | null;
};

/** "season" for anything about one season, "all-time" for everything else. */
export type CircleScope = "season" | "all-time";

export type ManagerCircleContent =
  | { kind: "image"; imagePath: string }
  | { kind: "initial"; initial: string; background: string; foreground: string }
  | { kind: "unknown" };

const MAX_CIRCLES = 3;

const palette = [
  { background: "#ff8200", foreground: "#19130d" },
  { background: "#2f80ed", foreground: "#ffffff" },
  { background: "#1aa36f", foreground: "#19130d" },
  { background: "#e84a8a", foreground: "#19130d" },
  { background: "#f5c542", foreground: "#19130d" },
  { background: "#7c5cff", foreground: "#ffffff" },
];

/** The same color every time for the same manager id. */
export function managerColor(managerKey: string | number | null | undefined) {
  const key = `${managerKey ?? "unknown"}`.trim().toLowerCase();
  const hash = [...key].reduce((sum, character) => (sum * 31 + character.charCodeAt(0)) >>> 0, 7);
  return palette[hash % palette.length];
}

export function managerInitial(name: string | null | undefined) {
  return name?.trim().charAt(0).toUpperCase() || "?";
}

/**
 * What goes in a manager's circle: that season's team image on season screens,
 * a colored initial when there is none, and always the initial on all-time ones.
 */
export function managerCircle(manager: CircleManager | null, scope: CircleScope): ManagerCircleContent {
  if (!manager) return { kind: "unknown" };
  if (scope === "season" && manager.logoPath) return { kind: "image", imagePath: manager.logoPath };
  return { kind: "initial", initial: managerInitial(manager.name), ...managerColor(manager.id) };
}

/** The managers to draw in an overlapping stack: each once, three at most. */
export function managerCircles<T extends { id: number }>(managers: readonly T[]): T[] {
  return managers
    .filter((manager, index) => managers.findIndex((other) => other.id === manager.id) === index)
    .slice(0, MAX_CIRCLES);
}
