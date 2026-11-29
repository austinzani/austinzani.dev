import { describe, expect, it } from "vitest";
import { firstName, gameSlug, shortNameLookup } from "./names";

describe("manager names on cards", () => {
  const shortName = shortNameLookup(["andrew foged", "andrew boylan", "aaron zani", "zachary s"]);

  it("uses first names", () => {
    expect(firstName("aaron zani")).toBe("Aaron");
    expect(shortName("aaron zani")).toBe("Aaron");
  });

  it("adds a last initial only when first names collide", () => {
    expect(shortName("andrew foged")).toBe("Andrew F.");
    expect(shortName("andrew boylan")).toBe("Andrew B.");
  });

  it("builds a stable ?game= slug without the full last name", () => {
    expect(gameSlug("andrew foged")).toBe("andrew-f");
    expect(gameSlug("zachary s")).toBe("zachary-s");
  });
});
