import type { ReactElement } from "react";
import satori from "satori";
import sharp from "sharp";
import { Resvg } from "@resvg/resvg-js";
import { fontFiles } from "./fonts.generated.server";
import { font, SIZE } from "./theme";
import type { RenderContext } from "./types";

type SatoriFont = Parameters<typeof satori>[1]["fonts"][number];

let fonts: SatoriFont[] | null = null;

function loadFonts(): SatoriFont[] {
  if (fonts) return fonts;
  const data = (file: string) => {
    const bytes = Buffer.from(fontFiles[file], "base64");
    return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
  };
  fonts = [
    { name: font.serif, data: data("instrument-serif-latin-400-normal.woff"), weight: 400, style: "normal" },
    { name: font.serif, data: data("instrument-serif-latin-400-italic.woff"), weight: 400, style: "italic" },
    { name: font.sans, data: data("space-grotesk-latin-400-normal.woff"), weight: 400, style: "normal" },
    { name: font.sans, data: data("space-grotesk-latin-600-normal.woff"), weight: 600, style: "normal" },
    { name: font.mono, data: data("ibm-plex-mono-latin-600-normal.woff"), weight: 600, style: "normal" },
  ];
  return fonts;
}

const imageCache = new Map<string, Promise<string | null>>();
const IMAGE_CACHE_LIMIT = 200;
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

/** Some CDNs (Sleeper) send the wrong Content-Type, so trust the bytes instead. */
function sniffType(bytes: Buffer): string | null {
  if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return "image/png";
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  if (bytes.subarray(0, 4).toString("ascii") === "RIFF" && bytes.subarray(8, 12).toString("ascii") === "WEBP") return "image/webp";
  if (bytes.subarray(0, 3).toString("ascii") === "GIF") return "image/gif";
  const head = bytes.subarray(0, 256).toString("utf8").trimStart();
  if (head.startsWith("<svg") || (head.startsWith("<?xml") && head.includes("<svg"))) return "image/svg+xml";
  return null;
}

async function fetchImage(url: string): Promise<string | null> {
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(5000) });
    if (!response.ok) return null;
    const bytes = Buffer.from(await response.arrayBuffer());
    const type = bytes.length <= MAX_IMAGE_BYTES ? sniffType(bytes) : null;
    // resvg can't draw WebP, which is what player photos are saved as.
    if (type === "image/webp") return `data:image/png;base64,${(await sharp(bytes).png().toBuffer()).toString("base64")}`;
    return type ? `data:${type};base64,${bytes.toString("base64")}` : null;
  } catch {
    return null;
  }
}

export function createRenderContext(origin: string): RenderContext {
  return {
    origin,
    image: (url) => {
      if (!url) return Promise.resolve(null);
      const absolute = new URL(url, origin).toString();
      let cached = imageCache.get(absolute);
      if (!cached) {
        if (imageCache.size >= IMAGE_CACHE_LIMIT) imageCache.clear();
        cached = fetchImage(absolute);
        imageCache.set(absolute, cached);
        // Don't keep failures around; the next render retries.
        cached.then((value) => value === null && imageCache.delete(absolute));
      }
      return cached;
    },
  };
}

export async function renderPng(element: ReactElement): Promise<Buffer> {
  const svg = await satori(element, { width: SIZE.width, height: SIZE.height, fonts: loadFonts() });
  return new Resvg(svg, { fitTo: { mode: "width", value: SIZE.width } }).render().asPng();
}
