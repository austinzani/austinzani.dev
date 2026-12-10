import { describe, expect, it } from "vitest";

import {
  buildOriginalPath,
  checkVideoFile,
  isOriginalPathForSentence,
  parseDogCount,
} from "./upload-rules";

const UUID = "3f2b8c1e-9a4d-4e2f-8b6a-1c2d3e4f5a6b";
const MB = 1024 * 1024;

describe("Dog Log upload rules", () => {
  it("builds and recognizes the original path under the Sentence's folder", () => {
    const path = buildOriginalPath(7, UUID, "IMG_0042.MOV");
    expect(path).toBe(`7/${UUID}/original.mov`);
    expect(isOriginalPathForSentence(path, 7)).toBe(true);
    expect(isOriginalPathForSentence(path, 8)).toBe(false);
    expect(isOriginalPathForSentence(`7/../8/${UUID}/original.mov`, 7)).toBe(false);
    expect(isOriginalPathForSentence(`7/${UUID}/video.mp4`, 7)).toBe(false);
    expect(buildOriginalPath(7, UUID, "no-extension")).toBe(`7/${UUID}/original.mp4`);
  });

  it.each([
    ["1", 1],
    ["10", 10],
    ["0", null],
    ["11", null],
    ["2.5", null],
    ["", null],
    ["abc", null],
  ])("parses dog count %j → %j", (raw, expected) => {
    expect(parseDogCount(raw)).toBe(expected);
  });

  it("accepts a video up to 10 minutes and 500MB", () => {
    expect(checkVideoFile({ type: "video/quicktime", size: 500 * MB, durationSeconds: 600 })).toBeNull();
  });

  it("lets a video through when the browser can't read its length", () => {
    expect(checkVideoFile({ type: "video/mp4", size: MB, durationSeconds: null })).toBeNull();
    expect(checkVideoFile({ type: "video/mp4", size: MB, durationSeconds: Number.NaN })).toBeNull();
  });

  it.each([
    [{ type: "image/jpeg", size: MB, durationSeconds: null }, /video/i],
    [{ type: "video/mp4", size: 500 * MB + 1, durationSeconds: 10 }, /500MB/],
    [{ type: "video/mp4", size: MB, durationSeconds: 600.5 }, /10 minutes/],
  ])("rejects %j", (file, message) => {
    expect(checkVideoFile(file)).toMatch(message);
  });
});
