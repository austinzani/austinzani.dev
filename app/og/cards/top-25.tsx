import supabase from "~/utils/supabase";
import { countdownRevealDay, isCountdownAlbumRevealed } from "~/utils/album-of-the-year";
import { createNewDateInTimeZone } from "~/utils/helpers";
import { color } from "../theme";
import { defineCard } from "../types";
import { Canvas, Col, Label, Serif } from "../ui";
import { intParam } from "../data.server";
import { revealLabel, WrappedGift } from "./top-25-album";

type Album = { rank: number; album: string; artist: string; art: string };
type Data = {
  year: number;
  /** Revealed albums, lowest rank first. The first one is the latest reveal. */
  shown: Album[];
  complete: boolean;
  revealedCount: number;
};

/** /music?year= and /music/story/:year. Mid-countdown only opened albums show. */
export default defineCard<Data>({
  load: async (params) => {
    const year = intParam(params, "year");
    if (!year) return null;
    const now = createNewDateInTimeZone("America/New_York");
    if (year > now.getFullYear()) return null;
    const { data } = await supabase
      .from("albums_of_the_year")
      .select("rank, album, artist, album_art_url")
      .eq("year", year)
      .order("rank", { ascending: true });
    const opened = (data ?? []).filter((row) => isCountdownAlbumRevealed(year, row.rank, now));
    if (!data?.length && year < now.getFullYear()) return null;
    return {
      year,
      shown: opened.slice(0, 5).map((row) => ({ rank: row.rank, album: row.album, artist: row.artist, art: row.album_art_url })),
      complete: opened.some((row) => row.rank === 1),
      revealedCount: opened.length,
    };
  },
  fallback: "top-100",
  cacheSeconds: (data) => (data.complete ? 24 * 3600 : 3600),
  text: ({ year, shown, complete, revealedCount }) => {
    const title = `Austin’s Top 25 of ${year}`;
    const [first, second] = shown;
    if (!first) return { title, description: "The countdown starts Dec 1, one album a day through Christmas.", alt: "A wrapped gift tagged Dec 1." };
    if (complete) {
      return {
        title,
        description: `The countdown is complete. #1: ${first.album} by ${first.artist}.${second ? ` #2: ${second.album} by ${second.artist}.` : ""}`,
        alt: `Album covers from Austin’s Top 25 of ${year}.`,
      };
    }
    return {
      title,
      description: `Day ${revealedCount} of 25. Latest: #${first.rank} ${first.album} by ${first.artist}. #${first.rank - 1} opens ${revealLabel(countdownRevealDay(first.rank - 1))}.`,
      alt: `Album covers revealed so far in Austin’s Top 25 of ${year}.`,
    };
  },
  render: async ({ year, shown, complete }, { image }) => {
    if (!shown.length) return <WrappedGift year={year} rank={25} revealDay={1} headline="The Top 25 is" />;
    const art = await Promise.all(shown.map((album) => image(album.art)));
    const [lead, ...rest] = shown;
    const cover = (src: string | null, size: number) =>
      src ? (
        <img src={src} width={size} height={size} style={{ boxSizing: "border-box", objectFit: "cover", border: `3px solid ${color.ink}` }} />
      ) : (
        <div style={{ boxSizing: "border-box", width: size, height: size, backgroundColor: color.ink }} />
      );
    const rankTag = (rank: number) => (
      <div
        style={{ boxSizing: "border-box", position: "absolute",
          left: -12,
          top: -12,
          display: "flex",
          backgroundColor: color.ink,
          color: color.paper,
          fontFamily: "IBM Plex Mono",
          fontWeight: 600,
          fontSize: 20,
          padding: "4px 10px",
          borderRadius: 4,
        }}
      >
        {`#${rank}`}
      </div>
    );
    return (
      <Canvas style={{ boxSizing: "border-box", padding: "56px 64px 56px 70px", alignItems: "center", gap: 40 }}>
        <Col style={{ flex: 1, minWidth: 0, gap: 18 }}>
          <Label size={22} tint={color.accentDeep}>Austin’s music</Label>
          <Col>
            <Serif size={132} style={{ lineHeight: 0.85 }}>Top 25</Serif>
            <Serif size={132} italic tint={color.accentInk} style={{ lineHeight: 0.85 }}>{`of ${year}`}</Serif>
          </Col>
          <Label size={19} style={{ marginTop: 8 }}>
            {complete ? "Countdown complete" : `#${lead.rank - 1} opens ${revealLabel(countdownRevealDay(lead.rank - 1))}`}
          </Label>
        </Col>
        <div style={{ boxSizing: "border-box", display: "flex", alignItems: "flex-end", gap: 24, width: 640, flexShrink: 0 }}>
          <div style={{ display: "flex", position: "relative", boxShadow: `10px 12px 0 ${color.accent}` }}>
            {cover(art[0], 320)}
            {rankTag(lead.rank)}
          </div>
          <div style={{ boxSizing: "border-box", display: "flex", flexWrap: "wrap", width: 284, gap: 22, columnGap: 24 }}>
            {rest.map((album, index) => (
              <div key={album.rank} style={{ display: "flex", position: "relative" }}>
                {cover(art[index + 1], 130)}
                {rankTag(album.rank)}
              </div>
            ))}
          </div>
        </div>
      </Canvas>
    );
  },
});
