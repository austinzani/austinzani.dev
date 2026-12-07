import { describe, expect, it } from "vitest";
import { DEFAULT_STORY_PANEL, storyPanel, withAlpha } from "./story-panel";

describe("storyPanel", () => {
  it("keeps dark panels dark, with cream text", () => {
    expect(storyPanel("#16411e")).toEqual({ panel: "#16411e", light: false });
  });

  it("flips pale panels to dark text", () => {
    expect(storyPanel("#dfe1e0")).toEqual({ panel: "#dfe1e0", light: true });
  });

  it("falls back to the default for missing or malformed colours", () => {
    expect(storyPanel(null).panel).toBe(DEFAULT_STORY_PANEL);
    expect(storyPanel("red").panel).toBe(DEFAULT_STORY_PANEL);
    expect(storyPanel(null).light).toBe(false);
  });
});

describe("withAlpha", () => {
  it("converts hex to rgba", () => {
    expect(withAlpha("#ff8200", 0.5)).toBe("rgba(255, 130, 0, 0.5)");
  });
});
