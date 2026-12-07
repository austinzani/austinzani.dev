import { useId, type CSSProperties } from "react";

/**
 * A wrapped present shown in place of a countdown album that hasn't been
 * revealed yet. Wraps cycle by reveal day so neighbouring tiles never match.
 */

type Wrap = {
  name: string;
  /** The paper's main colour, for solid fills around a patterned area. */
  base: string;
  ribbon: string;
  shade: string;
  paper: (id: string) => JSX.Element;
};

const CREAM = "#fff6ec";
const RED = "#c62828";
const GREEN = "#0f7a3a";
const INK = "#19130d";

export const GIFT_WRAPS: Wrap[] = [
  {
    name: "Candy stripe",
    base: RED,
    ribbon: GREEN,
    shade: "#0a5428",
    paper: (id) => (
      <pattern id={id} width="14" height="14" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
        <rect width="14" height="14" fill={RED} />
        <rect width="6" height="14" fill={CREAM} />
      </pattern>
    ),
  },
  {
    name: "Polka dot",
    base: GREEN,
    ribbon: RED,
    shade: "#8e1b1b",
    paper: (id) => (
      <pattern id={id} width="18" height="18" patternUnits="userSpaceOnUse">
        <rect width="18" height="18" fill={GREEN} />
        <circle cx="4.5" cy="4.5" r="2.4" fill={CREAM} />
        <circle cx="13.5" cy="13.5" r="2.4" fill={CREAM} />
      </pattern>
    ),
  },
  {
    name: "Records",
    base: RED,
    ribbon: CREAM,
    shade: INK,
    paper: (id) => (
      <pattern id={id} width="22" height="22" patternUnits="userSpaceOnUse">
        <rect width="22" height="22" fill={RED} />
        <circle cx="6" cy="6" r="4.6" fill={INK} />
        <circle cx="6" cy="6" r="1.5" fill={CREAM} />
        <circle cx="17" cy="17" r="4.6" fill={INK} />
        <circle cx="17" cy="17" r="1.5" fill={CREAM} />
      </pattern>
    ),
  },
  {
    name: "Gingham",
    base: CREAM,
    ribbon: GREEN,
    shade: "#0a5428",
    paper: (id) => (
      <pattern id={id} width="16" height="16" patternUnits="userSpaceOnUse">
        <rect width="16" height="16" fill={CREAM} />
        <rect width="8" height="16" fill={RED} fillOpacity=".45" />
        <rect width="16" height="8" fill={RED} fillOpacity=".45" />
      </pattern>
    ),
  },
  {
    name: "Snowflake",
    base: "#1d2b4f",
    ribbon: "#e0b043",
    shade: "#9a7416",
    paper: (id) => (
      <pattern id={id} width="20" height="20" patternUnits="userSpaceOnUse">
        <rect width="20" height="20" fill="#1d2b4f" />
        <path
          d="M5 2v6M2 5h6M2.9 2.9l4.2 4.2M7.1 2.9l-4.2 4.2"
          stroke={CREAM}
          strokeWidth="1"
          strokeLinecap="round"
        />
        <circle cx="15" cy="14" r="1.2" fill={CREAM} />
      </pattern>
    ),
  },
  {
    name: "Music notes",
    base: CREAM,
    ribbon: RED,
    shade: "#8e1b1b",
    paper: (id) => (
      <pattern id={id} width="24" height="24" patternUnits="userSpaceOnUse">
        <rect width="24" height="24" fill={CREAM} />
        <g fill={GREEN}>
          <ellipse cx="5" cy="10" rx="2.6" ry="2" transform="rotate(-20 5 10)" />
          <rect x="6.9" y="2" width="1.2" height="8" />
          <path d="M8.1 2c2 .8 3 2 3 4-.8-1-1.8-1.5-3-1.6z" />
          <ellipse cx="16" cy="21" rx="2.3" ry="1.8" transform="rotate(-20 16 21)" />
          <rect x="17.7" y="14" width="1.1" height="7" />
        </g>
      </pattern>
    ),
  },
  {
    name: "Ice stars",
    base: "#d6e6f2",
    ribbon: RED,
    shade: "#8e1b1b",
    paper: (id) => (
      <pattern id={id} width="24" height="24" patternUnits="userSpaceOnUse">
        <rect width="24" height="24" fill="#d6e6f2" />
        <path d="M6 2l1.3 3.7L11 7l-3.7 1.3L6 12 4.7 8.3 1 7l3.7-1.3z" fill="#ffffff" />
        <path d="M18 13l1 2.8 2.8 1-2.8 1-1 2.8-1-2.8-2.8-1 2.8-1z" fill="#1d2b4f" />
      </pattern>
    ),
  },
  {
    name: "Zigzag",
    base: GREEN,
    ribbon: CREAM,
    shade: "#0a5428",
    paper: (id) => (
      <pattern id={id} width="16" height="10" patternUnits="userSpaceOnUse">
        <rect width="16" height="10" fill={GREEN} />
        <path d="M0 7l4-4 4 4 4-4 4 4" fill="none" stroke="#7fc79a" strokeWidth="2" />
      </pattern>
    ),
  },
];

/** Dec 1 gets the first wrap, Dec 2 the second, and so on. */
export const wrapForDay = (day: number): Wrap =>
  GIFT_WRAPS[(((day - 1) % GIFT_WRAPS.length) + GIFT_WRAPS.length) % GIFT_WRAPS.length];

type GiftPaperProps = {
  /** Day of December the album unlocks (1–25). */
  day: number;
  /** How much to enlarge the pattern. */
  scale?: number;
  className?: string;
  style?: CSSProperties;
};

/** Just the wrapping paper for a day, filling its box. Used as a backdrop. */
export function GiftPaper({ day, scale = 5, className, style }: GiftPaperProps) {
  const paperId = `gift-bg-${useId().replace(/:/g, "")}`;
  const { paper } = wrapForDay(day);
  return (
    <svg className={className} style={style} aria-hidden="true">
      <defs>{paper(paperId)}</defs>
      <g transform={`scale(${scale})`}>
        <rect width="100%" height="100%" fill={`url(#${paperId})`} />
      </g>
    </svg>
  );
}

type GiftWrapProps = {
  /** Day of December the album unlocks (1–25). */
  day: number;
  className?: string;
};

export default function GiftWrap({ day, className }: GiftWrapProps) {
  const uid = useId().replace(/:/g, "");
  const paperId = `gift-paper-${uid}`;
  const clipId = `gift-clip-${uid}`;
  const { paper, ribbon, shade } = wrapForDay(day);
  const ribbonStroke = { fill: ribbon, stroke: shade, strokeWidth: 2, strokeLinejoin: "round" as const };

  return (
    <svg
      viewBox="0 0 120 120"
      className={className}
      role="img"
      aria-label={`Wrapped gift, opens Dec ${day}`}
    >
      <defs>
        {paper(paperId)}
        <clipPath id={clipId}>
          <rect width="120" height="120" />
        </clipPath>
      </defs>
      <g clipPath={`url(#${clipId})`}>
        <rect width="120" height="120" fill={`url(#${paperId})`} />
        <rect x="52" width="16" height="120" fill={ribbon} />
        <rect y="52" width="120" height="16" fill={ribbon} />
        <path
          d="M52 0v120M68 0v120M0 52h120M0 68h120"
          stroke={shade}
          strokeWidth="1.2"
          strokeOpacity=".55"
        />
      </g>
      <path d="M57 64 46 90l7-2.5 3.5 6.5L61 66z" {...ribbonStroke} />
      <path d="M63 64l11 26-7-2.5-3.5 6.5L59 66z" {...ribbonStroke} />
      <path d="M60 60C47 40 27 38 30 53c2.5 11 17 11 30 7z" {...ribbonStroke} />
      <path d="M60 60C73 40 93 38 90 53c-2.5 11-17 11-30 7z" {...ribbonStroke} />
      <path
        d="M54 56C47 47 39 46 37 51M66 56C73 47 81 46 83 51"
        fill="none"
        stroke={shade}
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeOpacity=".7"
      />
      <rect x="53" y="53" width="14" height="14" rx="4" {...ribbonStroke} />
    </svg>
  );
}

type GiftBowProps = {
  /** Day of December the album unlocks (1–25). */
  day: number;
  className?: string;
  style?: CSSProperties;
};

/**
 * The bow and its tails on their own, for laying over full-size ribbons. The
 * knot sits at (36, 26) in the 72×64 viewBox.
 */
export function GiftBow({ day, className, style }: GiftBowProps) {
  const { ribbon, shade } = wrapForDay(day);
  const ribbonStroke = { fill: ribbon, stroke: shade, strokeWidth: 1.5, strokeLinejoin: "round" as const };
  return (
    <svg viewBox="24 34 72 64" className={className} style={style} aria-hidden="true">
      <path d="M57 64 46 90l7-2.5 3.5 6.5L61 66z" {...ribbonStroke} />
      <path d="M63 64l11 26-7-2.5-3.5 6.5L59 66z" {...ribbonStroke} />
      <path d="M60 60C47 40 27 38 30 53c2.5 11 17 11 30 7z" {...ribbonStroke} />
      <path d="M60 60C73 40 93 38 90 53c-2.5 11-17 11-30 7z" {...ribbonStroke} />
      <path
        d="M54 56C47 47 39 46 37 51M66 56C73 47 81 46 83 51"
        fill="none"
        stroke={shade}
        strokeWidth="1.2"
        strokeLinecap="round"
        strokeOpacity=".7"
      />
      <rect x="53" y="53" width="14" height="14" rx="4" {...ribbonStroke} />
    </svg>
  );
}
