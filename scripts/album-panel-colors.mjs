#!/usr/bin/env node
// Works out the story-view panel colour for each Top 25 album from its cover.
//
// Usage:
//   node scripts/album-panel-colors.mjs              # albums with no colour yet
//   node scripts/album-panel-colors.mjs --year 2026  # one year
//   node scripts/album-panel-colors.mjs --all        # recompute every album
//
// Prints `update` statements to stdout; run them in the Supabase SQL editor.
// Reads with SUPABASE_URL + SUPABASE_ANON_KEY (.env.local, then .env, at the repo root).
//
// The colour is the cover's most prominent colourful cluster. Most covers get a
// deep shade of it (lightness 17%) for cream text; a mostly light cover gets a
// pale tint (lightness 88%) instead, and the page flips to dark text.

import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import dotenv from "dotenv";
import { createClient } from "@supabase/supabase-js";
import { Resvg } from "@resvg/resvg-js";

const SAMPLE = 48;
const CLUSTERS = 6;
const ITERATIONS = 15;

const rgbToHsl = ([r, g, b]) => {
  r /= 255;
  g /= 255;
  b /= 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h;
  if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
  else if (max === g) h = (b - r) / d + 2;
  else h = (r - g) / d + 4;
  return [h / 6, s, l];
};

const hslToRgb = ([h, s, l]) => {
  if (s === 0) return [l * 255, l * 255, l * 255];
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  const hue = (t) => {
    if (t < 0) t += 1;
    if (t > 1) t -= 1;
    if (t < 1 / 6) return p + (q - p) * 6 * t;
    if (t < 1 / 2) return q;
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
    return p;
  };
  return [hue(h + 1 / 3) * 255, hue(h) * 255, hue(h - 1 / 3) * 255];
};

const toHex = (rgb) =>
  "#" + rgb.map((v) => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, "0")).join("");

/** k-means over RGB pixels; deterministic seeds spread evenly through the image. */
function cluster(pixels) {
  let centres = Array.from({ length: CLUSTERS }, (_, i) =>
    pixels[Math.floor(((i + 0.5) * pixels.length) / CLUSTERS)].slice()
  );
  let labels = new Array(pixels.length).fill(0);
  for (let it = 0; it < ITERATIONS; it++) {
    labels = pixels.map((p) => {
      let best = 0;
      let bestD = Infinity;
      centres.forEach((c, i) => {
        const d = (p[0] - c[0]) ** 2 + (p[1] - c[1]) ** 2 + (p[2] - c[2]) ** 2;
        if (d < bestD) {
          bestD = d;
          best = i;
        }
      });
      return best;
    });
    centres = centres.map((c, i) => {
      const members = pixels.filter((_, j) => labels[j] === i);
      if (!members.length) return c;
      return [0, 1, 2].map((k) => members.reduce((sum, p) => sum + p[k], 0) / members.length);
    });
  }
  const shares = centres.map((_, i) => labels.filter((l) => l === i).length / pixels.length);
  return { centres, shares };
}

/** RGBA bytes of a cover → its panel colour as `#rrggbb`. */
export function panelColorFromPixels(rgba) {
  const pixels = [];
  for (let i = 0; i < rgba.length; i += 4) pixels.push([rgba[i], rgba[i + 1], rgba[i + 2]]);

  const { centres, shares } = cluster(pixels);
  let theme = null;
  centres.forEach((c, i) => {
    const [h, s, l] = rgbToHsl(c);
    // Favour colourful clusters, but not near-white paper or near-black ink.
    const score = shares[i] * (0.3 + s) * (l > 0.92 || l < 0.06 ? 0.4 : 1);
    if (!theme || score > theme.score) theme = { score, h, s };
  });

  const meanLightness = pixels.reduce((sum, p) => sum + rgbToHsl(p)[2], 0) / pixels.length;
  const light = meanLightness > 0.68;
  const hsl = light ? [theme.h, Math.min(theme.s, 0.45), 0.88] : [theme.h, Math.min(theme.s, 0.5), 0.17];
  return toHex(hslToRgb(hsl));
}

async function coverPixels(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${res.status} fetching ${url}`);
  const type = res.headers.get("content-type") || "image/jpeg";
  const data = Buffer.from(await res.arrayBuffer()).toString("base64");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${SAMPLE}" height="${SAMPLE}"><image width="${SAMPLE}" height="${SAMPLE}" preserveAspectRatio="none" href="data:${type};base64,${data}"/></svg>`;
  return new Resvg(svg).render().pixels;
}

async function main(argv) {
  const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
  dotenv.config({ path: path.join(repoRoot, ".env.local") });
  dotenv.config({ path: path.join(repoRoot, ".env") });
  const { SUPABASE_URL, SUPABASE_ANON_KEY } = process.env;
  if (!SUPABASE_URL || !SUPABASE_ANON_KEY) throw new Error("SUPABASE_URL and SUPABASE_ANON_KEY are required");

  const all = argv.includes("--all");
  const yearArg = argv.indexOf("--year");
  const year = yearArg >= 0 ? Number(argv[yearArg + 1]) : null;

  const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
  let query = supabase.from("albums_of_the_year").select("id, year, rank, album, album_art_url, panel_color");
  if (year) query = query.eq("year", year);
  if (!all) query = query.is("panel_color", null);
  const { data, error } = await query.order("year").order("rank");
  if (error) throw error;

  for (const album of data) {
    try {
      const colour = panelColorFromPixels(await coverPixels(album.album_art_url));
      console.log(`update albums_of_the_year set panel_color = '${colour}' where id = ${album.id}; -- ${album.year} #${album.rank}`);
    } catch (err) {
      console.error(`-- skipped ${album.year} #${album.rank} ${album.album}: ${err.message}`);
    }
  }
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  main(process.argv.slice(2)).catch((err) => {
    console.error(err.message);
    process.exit(1);
  });
}
