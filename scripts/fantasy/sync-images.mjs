#!/usr/bin/env node
// Keeps our own copies of team images and player photos in the fantasy-images
// bucket. Files are never deleted, so an old team image outlives a new one.
//
//   node scripts/fantasy/sync-images.mjs [--saved <folder>] [--write] [--production]
//
// --saved points at originals rescued earlier, named by the hash of their link.
// They win over the live link, since some links now serve something else.
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";
import { check, connect, readAll } from "./lib/db.mjs";
import { mapLimit } from "./lib/fetch.mjs";
import { kindOf, linkKey, photoSources } from "./lib/images.mjs";

const argv = process.argv.slice(2);
const { db, write } = connect(argv);
const saved = argv.includes("--saved") ? argv[argv.indexOf("--saved") + 1] : null;
const bucket = db.storage.from("fantasy-images");
const TYPES = { jpg: "image/jpeg", png: "image/png", gif: "image/gif", webp: "image/webp", svg: "image/svg+xml" };
let bytes = 0;

async function put(name, body, contentType) {
  bytes += body.length;
  if (write) check(`uploading ${name}`, await bucket.upload(name, body, { contentType, upsert: true, cacheControl: "31536000" }));
}

async function download(url) {
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(20_000), headers: { "User-Agent": "Mozilla/5.0" } });
    if (!response.ok) return null;
    const body = Buffer.from(await response.arrayBuffer());
    return body.length < 20_000_000 && kindOf(body) ? body : null;
  } catch { return null; }
}

/** A small copy for the site. Short animations keep moving; big ones become a still. */
async function webCopy(body, size, quality = 82) {
  const resize = (image) => image.resize({ width: size, height: size, fit: "inside", withoutEnlargement: true }).webp({ quality }).toBuffer();
  if (kindOf(body) === "gif") {
    const moving = await resize(sharp(body, { animated: true }));
    if (moving.length < 600_000) return moving;
  }
  return resize(sharp(body, kindOf(body) === "svg" ? { density: 200 } : {}));
}

// Teams
const teams = await readAll(db, "team", "id,year,team_name,logo,logo_path");
const byLink = Map.groupBy(teams.filter((t) => t.logo?.startsWith("http")), (t) => t.logo);
const files = saved ? new Map(fs.readdirSync(saved).filter((f) => !f.endsWith(".part")).map((f) => [f.split(".")[0], f])) : new Map();
const lost = [];
let teamImages = 0;
await mapLimit([...byLink], async ([link, users]) => {
  const key = linkKey(link), webPath = `teams/${key}.webp`;
  if (users.every((t) => t.logo_path === webPath)) return;
  const body = files.has(key) ? fs.readFileSync(path.join(saved, files.get(key))) : await download(link);
  if (!body) { lost.push(...users.map((t) => `${t.year} ${t.team_name}`)); return; }
  const kind = kindOf(body), originalPath = `teams/original/${key}.${kind}`;
  await put(originalPath, body, TYPES[kind]);
  await put(webPath, await webCopy(body, 400), TYPES.webp);
  teamImages++;
  if (write) check("team", await db.from("team").update({ logo_path: webPath, logo_original_path: originalPath }).in("id", users.map((t) => t.id)));
});
console.log({ team_images: teamImages, teams_without_an_image: teams.length - teams.filter((t) => t.logo).length, links_that_no_longer_work: lost.sort() });

// Players anyone in the league has ever drafted, rostered or claimed
const ids = new Set((await Promise.all([
  readAll(db, "lineup_entry", "id,player_id"), readAll(db, "draft_pick", "year,overall_pick,player_id", undefined, "year,overall_pick"),
  readAll(db, "transaction_item", "id,player_id"), readAll(db, "final_roster", "team_id,player_id", undefined, "team_id,player_id"),
])).flat().map((r) => r.player_id));
const wanted = (await readAll(db, "player")).filter((p) => ids.has(p.id) && !p.headshot_path);
const found = (await mapLimit(wanted, async (player) => {
  for (const { url, name } of photoSources(player)) {
    const body = await download(url);
    if (body) return { player, name, body, print: createHash("sha256").update(body).digest("hex") };
  }
  return { player };
}, 4));
// The same picture on several players is a site's stand-in, not a photo.
const repeats = Map.groupBy(found.filter((f) => f.body && f.player.position !== "DST"), (f) => f.print);
const real = found.filter((f) => f.body && (repeats.get(f.print)?.length ?? 1) < 3);
await mapLimit(real, async ({ player, name, body }) => {
  let small;
  try { small = await webCopy(body, 240, 80); } catch { return; }
  await put(name, small, TYPES.webp);
  if (write) check("player", await db.from("player").update({ headshot_path: name }).eq("id", player.id));
});
const missing = found.filter((f) => !real.includes(f)).map((f) => f.player.name);
console.log({ player_photos: real.length, silhouettes: missing.length, examples: missing.slice(0, 12), megabytes: +(bytes / 1e6).toFixed(1) });
