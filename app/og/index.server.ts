import { createRenderContext, renderPng } from "./render.server";
import type { Preview, PreviewCard } from "./types";
import about from "./cards/about";
import draft from "./cards/draft";
import headToHead from "./cards/head-to-head";
import home from "./cards/home";
import league from "./cards/league";
import manager from "./cards/manager";
import matchup from "./cards/matchup";
import members from "./cards/members";
import moves from "./cards/moves";
import musicShare from "./cards/music-share";
import player from "./cards/player";
import randomAlbum from "./cards/random-album";
import season from "./cards/season";
import top100 from "./cards/top-100";
import top25 from "./cards/top-25";
import top25Album from "./cards/top-25-album";
import tourDeSport from "./cards/tour-de-sport";
import week from "./cards/week";

/** Every link preview, by the id used in /og/<id>.png. See app/og/README.md. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const cards: Record<string, PreviewCard<any>> = {
  home,
  about,
  league,
  season,
  week,
  matchup,
  manager,
  player,
  draft,
  moves,
  "head-to-head": headToHead,
  "tour-de-sport": tourDeSport,
  members,
  "top-100": top100,
  "top-25": top25,
  "top-25-album": top25Album,
  "music-share": musicShare,
  "random-album": randomAlbum,
};

export type CardId = keyof typeof cards;
type Params = Record<string, string | number | null | undefined>;

function toSearchParams(params: Params): URLSearchParams {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== null && value !== undefined && value !== "") search.set(key, String(value));
  }
  return search;
}

/** Short content hash so a changed card gets a new image URL (unfurlers cache by URL). */
function version(text: string): string {
  let hash = 5381;
  for (let index = 0; index < text.length; index++) hash = ((hash << 5) + hash + text.charCodeAt(index)) | 0;
  return (hash >>> 0).toString(36);
}

async function loadCard(id: string, search: URLSearchParams, depth = 0): Promise<{ id: string; card: PreviewCard<unknown>; data: unknown; search: URLSearchParams } | null> {
  const card = cards[id];
  if (!card) return null;
  let data: unknown = null;
  try {
    data = await card.load(search);
  } catch (error) {
    console.error(`[og] ${id} load failed`, error);
  }
  if (data !== null) return { id, card, data, search };
  if (card.fallback && depth < 3) {
    const kept = Object.fromEntries((card.fallbackParams ?? []).map((key) => [key, search.get(key)]));
    return loadCard(card.fallback, toSearchParams(kept), depth + 1);
  }
  return null;
}

/**
 * Call from a route loader and return the result as `preview`; the route's
 * `meta = previewMeta()` turns it into tags.
 *
 *   preview: await getPreview(request, "season", { year: 2025 })
 */
export async function getPreview(request: Request, id: CardId, params: Params = {}): Promise<Preview | null> {
  const pageUrl = new URL(request.url);
  const loaded = await loadCard(id, toSearchParams(params));
  if (!loaded) return id === "home" ? null : getPreview(request, "home");
  const text = loaded.card.text(loaded.data);
  const imageSearch = new URLSearchParams(loaded.search);
  imageSearch.set("v", version(JSON.stringify(text)));
  return {
    title: text.title,
    description: text.description,
    imageAlt: text.alt ?? text.title,
    image: `${pageUrl.origin}/og/${loaded.id}.png?${imageSearch.toString()}`,
    url: `${pageUrl.origin}${pageUrl.pathname}${pageUrl.search}`,
  };
}

/** Used by app/routes/og.$card.tsx. */
export async function renderPreviewImage(id: string, search: URLSearchParams, origin: string) {
  search.delete("v");
  const loaded = await loadCard(id, search);
  if (!loaded) return null;
  const element = await loaded.card.render(loaded.data, createRenderContext(origin));
  const png = await renderPng(element);
  const cache = loaded.card.cacheSeconds;
  const seconds = typeof cache === "function" ? cache(loaded.data) : cache ?? 24 * 3600;
  return { png, seconds };
}
