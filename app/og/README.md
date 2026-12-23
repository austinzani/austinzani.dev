# Link previews

Every shareable page has a 1200×630 preview image plus a title and description. These are what iMessage, Slack and other apps show when someone pastes a link. All of it lives in this folder.

## How a preview is made

```
page loader ──getPreview(request, "season", { year })──▶ { title, description, image, url }
                                                              │
page meta = previewMeta() ──▶ og:/twitter: tags               │ image = /og/season.png?year=2025&v=…
                                                              ▼
app/routes/og.$card.tsx ──renderPreviewImage──▶ card.load → card.render → satori (SVG) → resvg (PNG)
```

One card file supplies both the text and the image, so they can't drift apart.

| File | What it does |
| --- | --- |
| `cards/<id>.tsx` | One card: `load(params)` → data, `text(data)` → title/description, `render(data)` → JSX. |
| `index.server.ts` | Registry of card ids, `getPreview` for loaders, `renderPreviewImage` for the image route. |
| `meta.ts` | `previewMeta()`, the `meta` export every route uses. Client-safe. |
| `ui.tsx`, `theme.ts` | Shared layout pieces and the palette and fonts. |
| `render.server.tsx` | Satori + resvg, embedded fonts, image fetching (sniffs bytes, because Sleeper mislabels types, and turns WebP into PNG, because resvg can't draw it). |
| `names.ts` | Manager names on cards: first name, plus last initial only on a collision ("Andrew F."). `gameSlug` builds `?game=`. |
| `fantasy-highlights.ts` | What the player, draft and moves cards pick out: seasons with a start, the biggest trade and bids. |
| `manager-chart.ts` | Manager card rule: 1–3 seasons → tiles, 4–15 → bars, 16+ → last 15 bars plus an earlier-seasons box. |
| `fonts/` + `fonts.generated.server.ts` | Instrument Serif, Space Grotesk and IBM Plex Mono, embedded as base64. Regenerate with `node scripts/build-og-fonts.mjs`. |

## Which page uses which card

| Page | Card |
| --- | --- |
| `/`, plus any route without its own card (privacy, terms) | `home` (via the root loader) |
| `/about` | `about` |
| `/fantasy_football` (`/all_time` redirects here), `/fantasy_football/managers`, `/fantasy_football/players` | `league` |
| `/fantasy_football/players/:id` | `player` |
| `/fantasy_football/season/:year` | `season` |
| `/fantasy_football/season/:year/draft` | `draft`; `season` before the draft |
| `/fantasy_football/season/:year/moves` | `moves`; `season` when no trades or bids are saved (2011–2017, or early in a season) |
| `/fantasy_football/season/:year/games?week=` | `week`; `season` with `?view=playoffs` |
| `/fantasy_football/season/:year/games/:week/:manager` | `matchup`; `week` for a bye |
| `/fantasy_football/manager/:id` | `manager` |
| `/fantasy_football/head_to_head?team_one=&team_two=` | `head-to-head` |
| `/fantasy_football/tour_de_sport`, `/tour_de_sport/:sport` | `tour-de-sport` (the sport page highlights its sport) |
| Members-only pages (constitution, town hall, rule submission, draw) | `members`, chosen on the login page from `?redirectTo=`, because signed-out unfurlers get redirected there. Never shows league content. |
| `/music` | `top-100`; `top-25` with `?year=`; `top-25-album` with `?year=&album=` |
| `/music/story/:year` | `top-25`; `top-25-album` with `?album=` |
| `/music/share/:id` | `music-share` |
| `/random_album` | `random-album` |
| `/hot-wings` | Its own static `share.jpg` (not part of this system) |

## Rules the cards follow

- **No unrevealed albums.** `top-25-album` checks `isCountdownAlbumRevealed` (in `~/utils/album-of-the-year`) before it queries anything. Before the reveal it renders a wrapped gift that shows only the reveal date.
- **No team names or logos on person cards.** Team names change every year, so the manager and head-to-head cards show people only. Season, week and matchup cards do show that year's team names and logos, because they describe that year. Get the logo with `getTeamImages()` from `data.server.ts`: many of the original links are dead.
- **No full last names.** Use `getShortName()` from `data.server.ts`.
- **Cache busting.** Unfurlers cache images by URL, so `getPreview` adds `v=<hash of title + description>`. When the text changes, the image URL changes too.

## Adding or changing a card

1. Copy a similar file in `cards/`. Keep to Satori's CSS: flexbox only, `display: flex` on any element with more than one child, and `boxSizing: "border-box"` on anything sized with padding or a border.
2. Register it in `index.server.ts`.
3. In the route: `preview: await getPreview(request, "<id>", { …params })` in the loader, and `export const meta = previewMeta();`.
4. Check the result at `http://localhost:3000/og/<id>.png?…`. Then check the tags with `curl -s <page> | grep og:`.

The original design options and recommendations are on the "austinzani.dev Share Previews" Claude Design canvas.
