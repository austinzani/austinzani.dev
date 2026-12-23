import { describe, expect, it } from "vitest";
import { managerCircle, managerCircles } from "./manager-circle";

const withImage = { id: 18, name: "sam jones", logoPath: "teams/a.webp" };
const withoutImage = { id: 29, name: "pat smith", logoPath: null };

describe("managerCircle", () => {
  it("shows the team image on a season screen", () => {
    expect(managerCircle(withImage, "season")).toEqual({ kind: "image", imagePath: "teams/a.webp" });
  });

  it("falls back to the initial when that season has no image", () => {
    expect(managerCircle(withoutImage, "season")).toMatchObject({ kind: "initial", initial: "P" });
  });

  it("shows the initial on an all-time screen, even when an image is passed", () => {
    expect(managerCircle(withImage, "all-time")).toMatchObject({ kind: "initial", initial: "S" });
  });

  it("keeps a manager's color the same everywhere", () => {
    const color = { background: "#f5c542", foreground: "#19130d" };
    expect(managerCircle(withImage, "all-time")).toMatchObject(color);
    expect(managerCircle({ ...withImage, logoPath: null }, "season")).toMatchObject(color);
  });

  it("marks a missing manager as unknown", () => {
    expect(managerCircle(null, "season")).toEqual({ kind: "unknown" });
  });
});

describe("managerCircles", () => {
  const manager = (id: number) => ({ id, name: `manager ${id}` });

  it("shows at most three, in the order given", () => {
    expect(managerCircles([4, 2, 3, 1].map(manager)).map((m) => m.id)).toEqual([4, 2, 3]);
  });

  it("shows a manager who had the player twice once", () => {
    expect(managerCircles([4, 2, 4, 1].map(manager)).map((m) => m.id)).toEqual([4, 2, 1]);
  });
});
