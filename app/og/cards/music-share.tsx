import supabase from "~/utils/supabase";
import { color, fitSize } from "../theme";
import { defineCard } from "../types";
import { Canvas, Col, Label, Serif } from "../ui";
import { intParam } from "../data.server";

type Data = { title: string; artist: string; type: string; blurb: string | null; art: string };

const stripFeature = (title: string) => title.replace(/\s*[([]\s*(feat|ft|with)\.?\s[^)\]]*[)\]]/gi, "").trim();

/** First sentence of the blurb, cut to fit three lines. */
function pullQuote(blurb: string | null): string | null {
  if (!blurb) return null;
  const sentence = blurb.trim().match(/^.+?[.!?](\s|$)/)?.[0]?.trim() ?? blurb.trim();
  return sentence.length > 110 ? `${sentence.slice(0, 107).trimEnd()}…` : sentence;
}

/** /music/share/:id — a song or album pick with Austin's note. */
export default defineCard<Data>({
  load: async (params) => {
    const id = intParam(params, "id");
    if (!id) return null;
    const { data } = await supabase.from("music_history").select("*").eq("id", id).maybeSingle();
    if (!data) return null;
    return { title: data.title, artist: data.artist, type: data.type, blurb: data.blurb, art: data.album_art_url };
  },
  fallback: "top-100",
  text: (pick) => ({
    title: `${pick.title} · ${pick.artist}`,
    description: pick.blurb ?? `Austin’s ${pick.type.toLowerCase()} pick: ${pick.title} by ${pick.artist}.`,
    alt: `${pick.title} by ${pick.artist} cover art.`,
  }),
  render: async (pick, { image }) => {
    const art = await image(pick.art);
    const quote = pullQuote(pick.blurb);
    const title = stripFeature(pick.title);
    const kind = pick.type.toLowerCase() === "album" ? "Album" : "Song";
    return (
      <Canvas style={{ boxSizing: "border-box", padding: "60px 70px 60px 64px", alignItems: "center", gap: 60 }}>
        {art ? (
          <img src={art} width={440} height={440} style={{ boxSizing: "border-box", flexShrink: 0, objectFit: "cover", border: `4px solid ${color.ink}`, boxShadow: `12px 14px 0 ${color.accent}` }} />
        ) : (
          <div style={{ boxSizing: "border-box", width: 440, height: 440, backgroundColor: color.ink, boxShadow: `12px 14px 0 ${color.accent}` }} />
        )}
        <Col style={{ flex: 1, minWidth: 0, gap: 18 }}>
          <Label size={20} tint={color.accentDeep}>{`Austin’s pick · ${kind}`}</Label>
          {quote ? (
            <Serif size={fitSize(quote, [[40, 58], [70, 50], [90, 44]], 40)} italic style={{ lineHeight: 1.08 }}>
              {`“${quote}”`}
            </Serif>
          ) : null}
          <Col style={{ boxSizing: "border-box", marginTop: 8, paddingTop: 18, borderTop: quote ? `2px dashed ${color.rule}` : "none", gap: 8 }}>
            <Serif size={quote ? fitSize(title, [[22, 46], [34, 38]], 32) : fitSize(title, [[14, 96], [24, 72]], 56)} style={{ lineHeight: 1 }}>
              {title}
            </Serif>
            <Label size={18}>{pick.artist}</Label>
          </Col>
        </Col>
      </Canvas>
    );
  },
});
