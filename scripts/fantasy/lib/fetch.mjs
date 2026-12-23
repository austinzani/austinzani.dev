// Network access for the importer: retries, and at most four requests at once.
const UA = { "User-Agent": "fantasy-history-importer" };

export async function getText(url) {
  for (let attempt = 1; ; attempt++) {
    try {
      const response = await fetch(url, { headers: UA, signal: AbortSignal.timeout(60_000) });
      if (response.ok) return await response.text();
      if (response.status < 500 && response.status !== 429) throw Object.assign(new Error(`${response.status} from ${url}`), { final: true });
      throw new Error(`${response.status} from ${url}`);
    } catch (error) {
      if (error.final || attempt === 4) throw error;
      await new Promise((resolve) => setTimeout(resolve, 1000 * 2 ** attempt));
    }
  }
}
export const getJson = async (url) => JSON.parse(await getText(url));

export async function mapLimit(items, work, limit = 4) {
  const results = new Array(items.length);
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) { const i = next++; results[i] = await work(items[i], i); }
  }));
  return results;
}

export const SLEEPER = "https://api.sleeper.app/v1";
export const sleeperStatsUrl = (year, week) =>
  `https://api.sleeper.com/stats/nfl/${year}/${week}?season_type=regular&${["QB", "RB", "WR", "TE", "K", "DEF"].map((p) => `position[]=${p}`).join("&")}`;
export const NFL_PLAYERS_URL = "https://github.com/nflverse/nflverse-data/releases/download/players/players.csv";

export function parseCsv(text) {
  const rows = [];
  let row = [], cell = "", quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === ",") { row.push(cell); cell = ""; }
    else if (c === "\n") { row.push(cell.replace(/\r$/, "")); rows.push(row); row = []; cell = ""; }
    else cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  const [header, ...body] = rows;
  return body.map((r) => Object.fromEntries(header.map((h, i) => [h, r[i] ?? ""])));
}
