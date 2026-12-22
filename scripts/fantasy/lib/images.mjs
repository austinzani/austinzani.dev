import { createHash } from "node:crypto";

/** Files are named after the link they came from, so a new image never replaces an old one. */
export const linkKey = (link) => createHash("sha256").update(link).digest("hex").slice(0, 16);

/** What the bytes really are. Web servers happily send an error page as image.jpg. */
export function kindOf(body) {
  if (body[0] === 0xff && body[1] === 0xd8) return "jpg";
  const head = body.subarray(0, 1500).toString("latin1");
  if (head.startsWith("\x89PNG")) return "png";
  if (head.startsWith("GIF8")) return "gif";
  if (head.startsWith("RIFF") && head.slice(8, 12) === "WEBP") return "webp";
  if (/<svg[\s>]/i.test(head) && !/<html/i.test(head)) return "svg";
  return null;
}

/** Where to look for a player's photo, best first. */
export function photoSources({ sleeper_id, espn_id, position }) {
  const sources = [];
  if (position === "DST") return sleeper_id ? [{ url: `https://sleepercdn.com/images/team_logos/nfl/${sleeper_id.toLowerCase()}.png`, name: `players/${sleeper_id}.webp` }] : [];
  if (sleeper_id) sources.push({ url: `https://sleepercdn.com/content/nfl/players/thumb/${sleeper_id}.jpg`, name: `players/s${sleeper_id}.webp` });
  if (espn_id) sources.push({ url: `https://a.espncdn.com/combiner/i?img=/i/headshots/nfl/players/full/${espn_id}.png&w=350&h=254`, name: `players/e${espn_id}.webp` });
  return sources;
}
