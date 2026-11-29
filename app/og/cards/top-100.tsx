import supabase from "~/utils/supabase";
import { color } from "../theme";
import { defineCard } from "../types";
import { Canvas, Col, Label, Serif } from "../ui";

type Data = { covers: Array<{ album: string; art: string }> };

/** /music (Top 100 tab). Covers come from the top tiers, so it follows the list. */
export default defineCard<Data>({
  load: async () => {
    const { data } = await supabase
      .from("top_100_albums")
      .select("id, album, artwork_url, tier")
      .in("tier", ["0", "1"])
      .order("tier", { ascending: true })
      .order("id", { ascending: true })
      .limit(4);
    return { covers: (data ?? []).map((row) => ({ album: row.album, art: row.artwork_url })) };
  },
  text: () => ({
    title: "Austin’s Top 100 Albums",
    description: "Every album I’ve ever loved, sorted into tiers. Plus a Top 25 countdown every December.",
    alt: "A wall of album covers from Austin’s Top 100.",
  }),
  render: async ({ covers }, { image }) => {
    const art = await Promise.all(covers.map((cover) => image(cover.art)));
    return (
      <Canvas tone="night">
        <div style={{ boxSizing: "border-box", position: "absolute", left: 560, top: 0, width: 640, height: 630, display: "flex", flexWrap: "wrap" }}>
          {art.map((src, index) =>
            src ? (
              <img key={index} src={src} width={320} height={315} style={{ objectFit: "cover" }} />
            ) : (
              <div key={index} style={{ boxSizing: "border-box", width: 320, height: 315, backgroundColor: color.nightPanel }} />
            )
          )}
        </div>
        <Col
          style={{ boxSizing: "border-box", position: "absolute",
            left: 0,
            top: 0,
            width: 560,
            height: 630,
            backgroundColor: color.night,
            padding: "60px 56px",
            justifyContent: "space-between",
          }}
        >
          <Label size={22} tint={color.nightAccent}>Austin’s music</Label>
          <Col>
            <Serif size={150} style={{ lineHeight: 0.85 }}>Top</Serif>
            <Serif size={150} italic tint={color.accent} style={{ lineHeight: 0.85 }}>100</Serif>
          </Col>
          <Label size={18} tint={color.nightMuted}>All-time albums · in tiers</Label>
        </Col>
      </Canvas>
    );
  },
});
