import memojiWave from "~/images/memoji_2.png";
import { color } from "../theme";
import { defineCard } from "../types";
import { Canvas, Col, Label, Serif } from "../ui";

const STICKERS = [
  { src: "/images/teams/bengals.png", left: 0, top: 200, rotate: -9 },
  { src: "/images/teams/celtics.png", left: 66, top: 300, rotate: 6 },
  { src: "/images/teams/bearcats.png", left: 172, top: 352, rotate: -4 },
  { src: "/images/teams/vols.png", left: 282, top: 338, rotate: 8 },
];

/** Home page, and the fallback for any route without its own card. */
export default defineCard<Record<string, never>>({
  load: async () => ({}),
  text: () => ({
    title: "Austin Zani",
    description: "Husband. Father. Bearcat. Builder. Fantasy football, album rankings and the apps I build.",
    alt: "Austin Zani: husband, father, Bearcat, builder.",
  }),
  cacheSeconds: 7 * 24 * 3600,
  render: async (_data, { image }) => {
    const [memoji, ...stickers] = await Promise.all([image(memojiWave), ...STICKERS.map((sticker) => image(sticker.src))]);
    return (
      <Canvas style={{ boxSizing: "border-box", padding: "64px 60px 64px 70px", alignItems: "center" }}>
        <Col style={{ flex: 1, minWidth: 0, gap: 16 }}>
          <Label size={24} tint={color.accentDeep} style={{ alignItems: "center", gap: 10 }}>
            <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke={color.accentDeep} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21Z" />
              <circle cx="12" cy="9.5" r="2.5" />
            </svg>
            Cincinnati, OH
          </Label>
          <Col>
            <Serif size={150} style={{ lineHeight: 0.88 }}>Austin</Serif>
            <Serif size={150} style={{ lineHeight: 0.88 }}>Zani</Serif>
          </Col>
          <Serif size={46} italic tint={color.accentInk} style={{ marginTop: 4, lineHeight: 1.1 }}>
            Husband. Father. Bearcat. Builder.
          </Serif>
          <Label size={20} style={{ marginTop: 14 }}>Fantasy football · Album rankings · Apps</Label>
        </Col>
        <div style={{ boxSizing: "border-box", display: "flex", position: "relative", width: 400, height: 470, flexShrink: 0 }}>
          <div
            style={{ boxSizing: "border-box", position: "absolute",
              right: 10,
              top: 10,
              width: 320,
              height: 320,
              borderRadius: 160,
              border: `4px solid ${color.ink}`,
              backgroundColor: color.paper,
              overflow: "hidden",
              display: "flex",
              alignItems: "flex-end",
              justifyContent: "center",
              boxShadow: `10px 12px 0 ${color.accent}`,
            }}
          >
            {memoji ? <img src={memoji} width={292} height={292} style={{ objectFit: "contain" }} /> : null}
          </div>
          {STICKERS.map((sticker, index) => (
            <div
              key={sticker.src}
              style={{ boxSizing: "border-box", position: "absolute",
                left: sticker.left,
                top: sticker.top,
                width: 96,
                height: 96,
                borderRadius: 48,
                backgroundColor: "#fffdf8",
                border: `3px solid ${color.ink}`,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                transform: `rotate(${sticker.rotate}deg)`,
              }}
            >
              {stickers[index] ? <img src={stickers[index]!} width={62} height={62} style={{ objectFit: "contain" }} /> : null}
            </div>
          ))}
        </div>
      </Canvas>
    );
  },
});
