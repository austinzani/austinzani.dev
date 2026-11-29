import { color, font } from "../theme";
import { defineCard } from "../types";
import { Canvas, Label, Serif } from "../ui";

const PHOTOS = [
  { label: "Spritz", src: "/images/work/spritz.jpg", left: 56, top: 250, rotate: -3, highlight: false, position: "center" },
  { label: "9·9·9", src: "/images/work/999-scoreboard.jpg", left: 425, top: 228, rotate: 1.5, highlight: true, position: "top" },
  { label: "Tides", src: "/images/work/tides-poster.jpg", left: 794, top: 256, rotate: -1.5, highlight: false, position: "center" },
];

export default defineCard<Record<string, never>>({
  load: async () => ({}),
  text: () => ({
    title: "More About Me · Austin Zani",
    description: "Lead engineer, app builder, vinyl collector. Spritz, Tides, the 9·9·9 Challenge and more.",
    alt: "Polaroids of Spritz, the 9·9·9 Challenge and Tides.",
  }),
  cacheSeconds: 7 * 24 * 3600,
  render: async (_data, { image }) => {
    const photos = await Promise.all(PHOTOS.map((photo) => image(photo.src)));
    return (
      <Canvas tone="night">
        <Label size={22} tint={color.nightAccent} style={{ position: "absolute", left: 64, top: 54 }}>More about me</Label>
        <Serif size={96} style={{ position: "absolute", left: 64, top: 92, lineHeight: 1 }}>The Work</Serif>
        <Label size={18} tint={color.nightMuted} style={{ position: "absolute", right: 64, top: 62 }}>Austin Zani</Label>
        {PHOTOS.map((photo, index) => (
          <div
            key={photo.label}
            style={{ boxSizing: "border-box", position: "absolute",
              left: photo.left,
              top: photo.top,
              width: 350,
              display: "flex",
              flexDirection: "column",
              backgroundColor: color.paper,
              padding: "14px 14px 18px",
              transform: `rotate(${photo.rotate}deg)`,
            }}
          >
            {photos[index] ? (
              <img src={photos[index]!} width={322} height={230} style={{ objectFit: "cover", objectPosition: photo.position }} />
            ) : (
              <div style={{ boxSizing: "border-box", width: 322, height: 230, backgroundColor: color.nightPanel }} />
            )}
            <div
              style={{ boxSizing: "border-box", position: "absolute",
                top: -22,
                left: 22,
                display: "flex",
                backgroundColor: color.paper,
                border: `2.5px solid ${photo.highlight ? color.accent : color.ink}`,
                borderRadius: 4,
                padding: "6px 14px",
                fontFamily: font.mono,
                fontWeight: 600,
                fontSize: 17,
                letterSpacing: 1.7,
                textTransform: "uppercase",
                color: photo.highlight ? color.accentDeep : color.ink,
              }}
            >
              {photo.label}
            </div>
          </div>
        ))}
      </Canvas>
    );
  },
});
