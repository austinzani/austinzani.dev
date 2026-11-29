import supabase from "~/utils/supabase";
import { countdownRevealDay, isCountdownAlbumRevealed } from "~/utils/album-of-the-year";
import { createNewDateInTimeZone } from "~/utils/helpers";
import { color, fitSize } from "../theme";
import { defineCard } from "../types";
import { Canvas, Col, Label, Serif } from "../ui";
import { intParam } from "../data.server";

type Revealed = { wrapped: false; year: number; rank: number; album: string; artist: string; art: string; blurb: string | null };
type Wrapped = { wrapped: true; year: number; rank: number; revealDay: number };
type Data = Revealed | Wrapped;

export const revealLabel = (day: number) => `Dec ${day}`;

/**
 * /music?year=&album= and /music/story/:year?album=. Before an album's reveal
 * day the card is a wrapped gift: no album, artist or art is loaded, so
 * nothing can leak through the image either.
 */
export default defineCard<Data>({
  load: async (params) => {
    const year = intParam(params, "year");
    const rank = intParam(params, "rank");
    if (!year || !rank || rank > 25) return null;
    const now = createNewDateInTimeZone("America/New_York");
    if (year > now.getFullYear()) return null;
    if (!isCountdownAlbumRevealed(year, rank, now)) {
      return { wrapped: true, year, rank, revealDay: countdownRevealDay(rank) };
    }
    const { data } = await supabase
      .from("albums_of_the_year")
      .select("album, artist, album_art_url, blurb")
      .eq("year", year)
      .eq("rank", rank)
      .maybeSingle();
    if (!data) return null;
    return { wrapped: false, year, rank, album: data.album, artist: data.artist, art: data.album_art_url, blurb: data.blurb };
  },
  fallback: "top-100",
  cacheSeconds: (data) => (data.wrapped ? 3600 : 24 * 3600),
  text: (data) =>
    data.wrapped
      ? {
          title: `#${data.rank} of ${data.year} · Unwraps ${revealLabel(data.revealDay)}`,
          description: `Austin’s Top 25 countdown reveals one album a day. This one opens ${
            data.rank === 1 ? "Christmas Day" : revealLabel(data.revealDay)
          }.`,
          alt: `A wrapped gift tagged ${revealLabel(data.revealDay)}.`,
        }
      : {
          title: `#${data.rank} of ${data.year} · ${data.album} by ${data.artist}`,
          description: data.blurb ?? `Austin’s Top 25 of ${data.year}, revealed one album a day through Christmas.`,
          alt: `${data.album} by ${data.artist} cover art.`,
        },
  render: async (data, { image }) => {
    if (data.wrapped) return <WrappedGift year={data.year} rank={data.rank} revealDay={data.revealDay} />;
    const art = await image(data.art);
    return (
      <Canvas style={{ boxSizing: "border-box", padding: "56px 70px 56px 64px", alignItems: "center", gap: 60 }}>
        {art ? (
          <img src={art} width={500} height={500} style={{ boxSizing: "border-box", flexShrink: 0, objectFit: "cover", border: `4px solid ${color.ink}`, boxShadow: `14px 16px 0 ${color.accent}` }} />
        ) : (
          <div style={{ boxSizing: "border-box", width: 500, height: 500, backgroundColor: color.ink }} />
        )}
        <Col style={{ flex: 1, minWidth: 0, gap: 10 }}>
          <Label size={22} tint={color.accentDeep}>{`Austin’s Top 25 · ${data.year}`}</Label>
          <Serif size={210} tint={color.accentInk} style={{ lineHeight: 0.8 }}>{`#${data.rank}`}</Serif>
          <Serif size={fitSize(data.album, [[10, 100], [16, 76], [24, 60], [34, 48]], 40)} style={{ marginTop: 10, lineHeight: 0.95 }}>
            {data.album}
          </Serif>
          <Serif size={fitSize(data.artist, [[18, 52], [30, 40]], 32)} italic tint={color.muted} style={{ lineHeight: 1.05 }}>
            {data.artist}
          </Serif>
        </Col>
      </Canvas>
    );
  },
});

/** Shared with the year card when nothing from a year has opened yet. */
export function WrappedGift({ year, rank, revealDay, headline }: { year: number; rank: number; revealDay: number; headline?: string }) {
  return (
    <Canvas style={{ boxSizing: "border-box", padding: "60px 40px 60px 70px", alignItems: "center" }}>
      <Col style={{ flex: 1, minWidth: 0, gap: 18 }}>
        <Label size={22} tint={color.accentDeep}>{`Austin’s Top 25 · ${year}`}</Label>
        <Col>
          <Serif size={124} style={{ lineHeight: 0.86 }}>{headline ?? `#${rank} is still`}</Serif>
          <Serif size={124} italic tint={color.accentInk} style={{ lineHeight: 0.86 }}>wrapped.</Serif>
        </Col>
        <Label size={20} style={{ marginTop: 10 }}>One album a day · Dec 1–25</Label>
      </Col>
      <div style={{ boxSizing: "border-box", display: "flex", position: "relative", width: 470, height: 500, flexShrink: 0 }}>
        <svg width="420" height="420" viewBox="0 0 200 200" style={{ position: "absolute", left: 10, top: 60 }}>
          <rect x="30" y="84" width="140" height="100" rx="6" fill={color.accent} stroke={color.ink} strokeWidth="5" />
          <rect x="20" y="60" width="160" height="32" rx="6" fill={color.accent} stroke={color.ink} strokeWidth="5" />
          <rect x="88" y="60" width="24" height="124" fill={color.ink} />
          <path d="M100 60 C70 18 34 36 62 60 Z" fill={color.paper} stroke={color.ink} strokeWidth="5" strokeLinejoin="round" />
          <path d="M100 60 C130 18 166 36 138 60 Z" fill={color.paper} stroke={color.ink} strokeWidth="5" strokeLinejoin="round" />
          <circle cx="100" cy="60" r="9" fill={color.ink} />
        </svg>
        <Col
          style={{ boxSizing: "border-box", position: "absolute",
            right: 0,
            top: 20,
            width: 214,
            backgroundColor: color.paper,
            border: `3px solid ${color.ink}`,
            borderRadius: "8px 30px 30px 8px",
            padding: "18px 18px 18px 26px",
            transform: "rotate(9deg)",
            gap: 6,
            boxShadow: "5px 6px 0 rgba(25,19,13,0.2)",
          }}
        >
          <Label size={14}>To: you</Label>
          <Serif size={52} style={{ lineHeight: 1 }}>{revealLabel(revealDay)}</Serif>
          <Label size={14} tint={color.accentDeep}>Do not open early</Label>
        </Col>
      </div>
    </Canvas>
  );
}
