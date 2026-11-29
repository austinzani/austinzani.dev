import supabase from "~/utils/supabase";
import { color } from "../theme";
import { defineCard } from "../types";
import { Canvas, Col, Label, Serif } from "../ui";

type Data = { covers: string[] };

const PICKS = ["Blonde", "Discovery", "Coloring Book"];
const LAYOUT = [
  { left: 600, top: 150, rotate: -14 },
  { left: 700, top: 120, rotate: -4 },
  { left: 800, top: 150, rotate: 7 },
];

/** /random_album. Static: the pick isn't in the URL, so the card never spoils it. */
export default defineCard<Data>({
  load: async () => {
    const { data } = await supabase.from("top_100_albums").select("album, artwork_url").in("album", PICKS);
    const byName = new Map((data ?? []).map((row) => [row.album, row.artwork_url]));
    return { covers: PICKS.map((name) => byName.get(name)).filter((art): art is string => Boolean(art)) };
  },
  text: () => ({
    title: "Random Album Picker",
    description: "Let fate choose your next album from Austin’s Top 100.",
    alt: "Album covers fanned out behind a question mark.",
  }),
  cacheSeconds: 7 * 24 * 3600,
  render: async ({ covers }, { image }) => {
    const art = await Promise.all(covers.map((cover) => image(cover)));
    return (
      <Canvas style={{ boxSizing: "border-box", padding: "60px 70px" }}>
        <Col style={{ gap: 18 }}>
          <Label size={22} tint={color.accentDeep}>Random album picker</Label>
          <Col>
            <Serif size={140} style={{ lineHeight: 0.86 }}>Let fate</Serif>
            <Serif size={140} italic tint={color.accentInk} style={{ lineHeight: 0.86 }}>choose.</Serif>
          </Col>
        </Col>
        <Label size={19} style={{ position: "absolute", left: 70, bottom: 60 }}>From Austin’s Top 100</Label>
        {art.map((src, index) =>
          src ? (
            <img
              key={index}
              src={src}
              width={240}
              height={240}
              style={{ boxSizing: "border-box", position: "absolute",
                left: LAYOUT[index].left,
                top: LAYOUT[index].top,
                objectFit: "cover",
                border: `3px solid ${color.ink}`,
                boxShadow: "6px 8px 0 rgba(25,19,13,0.25)",
                transform: `rotate(${LAYOUT[index].rotate}deg)`,
              }}
            />
          ) : null
        )}
        <div
          style={{ boxSizing: "border-box", position: "absolute",
            left: 740,
            top: 250,
            width: 280,
            height: 280,
            backgroundColor: color.accent,
            border: `3px solid ${color.ink}`,
            boxShadow: "8px 10px 0 rgba(25,19,13,0.3)",
            transform: "rotate(-2deg)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <Serif size={220} tint={color.ink} style={{ marginTop: 30 }}>?</Serif>
        </div>
      </Canvas>
    );
  },
});
