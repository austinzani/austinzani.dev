import { describe, expect, it } from "vitest";
import { latestRevealedCountdownYear } from "./album-of-the-year";

describe("latestRevealedCountdownYear", () => {
  it("uses last year's list before Christmas", () => {
    expect(latestRevealedCountdownYear(new Date(2026, 10, 28))).toBe(2025);
    expect(latestRevealedCountdownYear(new Date(2026, 11, 24))).toBe(2025);
  });

  it("uses this year's list from Christmas Day on", () => {
    expect(latestRevealedCountdownYear(new Date(2026, 11, 25))).toBe(2026);
    expect(latestRevealedCountdownYear(new Date(2026, 11, 31))).toBe(2026);
  });

  it("uses last year's list in January", () => {
    expect(latestRevealedCountdownYear(new Date(2027, 0, 2))).toBe(2026);
  });
});

import { isCountdownAlbumRevealed } from "./album-of-the-year";

describe("isCountdownAlbumRevealed", () => {
  it("keeps the current year hidden before December", () => {
    expect(isCountdownAlbumRevealed(2026, 25, new Date(2026, 10, 30))).toBe(false);
  });

  it("opens #n on Dec (26 - n)", () => {
    expect(isCountdownAlbumRevealed(2026, 25, new Date(2026, 11, 1))).toBe(true);
    expect(isCountdownAlbumRevealed(2026, 24, new Date(2026, 11, 1))).toBe(false);
    expect(isCountdownAlbumRevealed(2026, 1, new Date(2026, 11, 24))).toBe(false);
    expect(isCountdownAlbumRevealed(2026, 1, new Date(2026, 11, 25))).toBe(true);
  });

  it("treats past years as revealed and future years as hidden", () => {
    expect(isCountdownAlbumRevealed(2025, 1, new Date(2026, 0, 1))).toBe(true);
    expect(isCountdownAlbumRevealed(2027, 25, new Date(2026, 11, 31))).toBe(false);
  });
});
