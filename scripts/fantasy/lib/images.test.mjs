import { expect, it } from "vitest";
import { kindOf, linkKey, photoSources } from "./images.mjs";

it("spots an error page pretending to be an image", () => {
  expect(kindOf(Buffer.from("<!DOCTYPE html><html><svg></svg></html>"))).toBeNull();
  expect(kindOf(Buffer.from('<?xml version="1.0"?><svg xmlns="x"></svg>'))).toBe("svg");
  expect(kindOf(Buffer.from([0xff, 0xd8, 0xff]))).toBe("jpg");
});
it("names rescued files the same way the rescue did", () => {
  expect(linkKey("http://www.xxlmag.com/wp-content/uploads/2011/12/FINALFRONT-620x620.jpg")).toBe("32d76289d62ce542");
});
it("prefers Sleeper's photo, then ESPN's", () => {
  expect(photoSources({ sleeper_id: "4046", espn_id: 3139477, position: "QB" }).map((s) => s.name)).toEqual(["players/s4046.webp", "players/e3139477.webp"]);
});
