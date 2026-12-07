/** Story view panel used when an album has no colour of its own yet. */
export const DEFAULT_STORY_PANEL = "#23262b";

export type StoryPanel = {
  /** Background behind the album details, and the page itself. */
  panel: string;
  /** True for a pale panel, which needs dark text. */
  light: boolean;
};

const HEX = /^#[0-9a-f]{6}$/i;

const relativeLuminance = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const v = parseInt(hex.slice(i, i + 2), 16) / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

/** The album's stored panel colour (or the default) and which text it needs. */
export function storyPanel(colour: string | null | undefined): StoryPanel {
  const panel = colour && HEX.test(colour) ? colour.toLowerCase() : DEFAULT_STORY_PANEL;
  return { panel, light: relativeLuminance(panel) > 0.4 };
}

/** `#rrggbb` → `rgba(r, g, b, alpha)`. */
export function withAlpha(hex: string, alpha: number): string {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}
