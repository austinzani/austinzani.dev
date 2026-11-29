import type { CSSProperties, ReactNode } from "react";
import { color, font, SIZE } from "./theme";

// Satori supports a subset of CSS: flexbox only (no grid), and every element
// with more than one child needs display:flex. These primitives keep cards
// inside that subset.

type BoxProps = { children?: ReactNode; style?: CSSProperties };

export function Canvas({ children, style, tone = "paper" }: BoxProps & { tone?: "paper" | "night" }) {
  const toneStyle: CSSProperties =
    tone === "paper"
      ? {
          backgroundColor: color.paper,
          backgroundImage: "radial-gradient(circle, rgba(25,19,13,0.12) 1.6px, transparent 1.7px)",
          backgroundSize: "26px 26px",
          color: color.ink,
        }
      : { backgroundColor: color.night, color: color.nightText };
  return (
    <div
      style={{ boxSizing: "border-box", width: SIZE.width,
        height: SIZE.height,
        display: "flex",
        position: "relative",
        overflow: "hidden",
        fontFamily: font.sans,
        ...toneStyle,
        ...style,
      }}
    >
      {children}
    </div>
  );
}

export function Row({ children, style }: BoxProps) {
  return <div style={{ boxSizing: "border-box", display: "flex", flexDirection: "row", ...style }}>{children}</div>;
}

export function Col({ children, style }: BoxProps) {
  return <div style={{ boxSizing: "border-box", display: "flex", flexDirection: "column", ...style }}>{children}</div>;
}

/** Uppercase mono label: kickers, captions, legends. */
export function Label({ children, size = 20, tint = color.muted, style }: BoxProps & { size?: number; tint?: string }) {
  return (
    <div
      style={{
        display: "flex",
        fontFamily: font.mono,
        fontWeight: 600,
        fontSize: size,
        letterSpacing: size * 0.14,
        textTransform: "uppercase",
        color: tint,
        ...style,
      }}
    >
      {children}
    </div>
  );
}

export function Serif({ children, size, italic, tint, style }: BoxProps & { size: number; italic?: boolean; tint?: string }) {
  return (
    <div
      style={{
        display: "flex",
        fontFamily: font.serif,
        fontWeight: 400,
        fontStyle: italic ? "italic" : "normal",
        fontSize: size,
        lineHeight: 0.9,
        color: tint,
        ...style,
      }}
    >
      {children}
    </div>
  );
}

export function Mono({ children, size, tint, style }: BoxProps & { size: number; tint?: string }) {
  return (
    <div style={{ display: "flex", fontFamily: font.mono, fontWeight: 600, fontSize: size, lineHeight: 1, color: tint, ...style }}>
      {children}
    </div>
  );
}

/** Round image, or a serif initial when the image is missing. */
export function Badge({
  src,
  name,
  size,
  ring = color.ink,
  ringWidth = 3,
  dim,
  fill = color.nightPanel,
  letterTint = color.accent,
}: {
  src?: string | null;
  name: string;
  size: number;
  ring?: string;
  ringWidth?: number;
  dim?: boolean;
  fill?: string;
  letterTint?: string;
}) {
  const shared: CSSProperties = {
    boxSizing: "border-box",
    width: size,
    height: size,
    borderRadius: size / 2,
    border: `${ringWidth}px solid ${ring}`,
    opacity: dim ? 0.7 : 1,
  };
  if (src) {
    return <img src={src} width={size} height={size} style={{ ...shared, objectFit: "cover" }} />;
  }
  return (
    <div style={{ ...shared, display: "flex", alignItems: "center", justifyContent: "center", backgroundColor: fill }}>
      <Serif size={size * 0.62} tint={letterTint} style={{ marginTop: size * 0.08 }}>
        {name.charAt(0).toUpperCase() || "?"}
      </Serif>
    </div>
  );
}

/** Pennant/banner shape (flat top, notched bottom) drawn as SVG behind its content. */
export function Banner({
  width,
  height,
  children,
  fill = color.nightPanel,
  stripe = color.accent,
  stripeHeight = 12,
  notch = 0.14,
  style,
}: BoxProps & { width: number; height: number; fill?: string; stripe?: string; stripeHeight?: number; notch?: number }) {
  const bottom = height * (1 - notch);
  return (
    <div style={{ display: "flex", position: "relative", width, height, ...style }}>
      <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} style={{ position: "absolute", left: 0, top: 0 }}>
        <polygon points={`0,0 ${width},0 ${width},${bottom} ${width / 2},${height} 0,${bottom}`} fill={fill} />
        <rect x="0" y="0" width={width} height={stripeHeight} fill={stripe} />
      </svg>
      <div
        style={{ boxSizing: "border-box", display: "flex",
          flexDirection: "column",
          alignItems: "center",
          position: "relative",
          width,
          height,
          paddingTop: stripeHeight + 22,
        }}
      >
        {children}
      </div>
    </div>
  );
}

/** Half-circle cutouts on the left and right edges of a ticket. */
export function TicketNotches({ fill, height }: { fill: string; height: number }) {
  const size = 50;
  const top = height / 2 - size / 2;
  return (
    <>
      <div style={{ boxSizing: "border-box", position: "absolute", left: -size / 2, top, width: size, height: size, borderRadius: size / 2, backgroundColor: fill }} />
      <div style={{ boxSizing: "border-box", position: "absolute", right: -size / 2, top, width: size, height: size, borderRadius: size / 2, backgroundColor: fill }} />
    </>
  );
}
