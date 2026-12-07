import { describe, expect, it } from "vitest";
import { panelColorFromPixels } from "./album-panel-colors.mjs";

/** A cover filled with one colour, plus an optional block of another. */
const cover = (fill, block = null, blockShare = 0) => {
  const count = 48 * 48;
  const rgba = new Uint8Array(count * 4);
  for (let i = 0; i < count; i++) {
    const c = block && i < count * blockShare ? block : fill;
    rgba.set([...c, 255], i * 4);
  }
  return rgba;
};

const lightness = (hex) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  return (Math.max(r, g, b) + Math.min(r, g, b)) / 2;
};

describe("panelColorFromPixels", () => {
  it("darkens a colourful cover to a deep shade of its hue", () => {
    const colour = panelColorFromPixels(cover([42, 196, 72]));
    expect(colour).toMatch(/^#[0-9a-f]{6}$/);
    expect(lightness(colour)).toBeCloseTo(0.17, 1);
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(colour.slice(i, i + 2), 16));
    expect(g).toBeGreaterThan(r);
    expect(g).toBeGreaterThan(b);
  });

  it("gives a mostly light cover a pale tint", () => {
    expect(lightness(panelColorFromPixels(cover([236, 232, 223])))).toBeCloseTo(0.88, 1);
  });

  it("prefers a colourful block over a larger grey field", () => {
    const colour = panelColorFromPixels(cover([60, 60, 60], [33, 139, 198], 0.35));
    const [r, , b] = [1, 3, 5].map((i) => parseInt(colour.slice(i, i + 2), 16));
    expect(b).toBeGreaterThan(r);
  });
});
