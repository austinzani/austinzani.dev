import { useCallback, useEffect, useRef } from "react";
import { LoaderFunctionArgs, redirect } from "@remix-run/node";
import { useLoaderData } from "@remix-run/react";
import supabase from "~/utils/supabase";
import { getPreview } from "~/og/index.server";
import { previewMeta } from "~/og/meta";
import { createNewDateInTimeZone } from "~/utils/helpers";
import { countdownRevealDay, isCountdownAlbumRevealed } from "~/utils/album-of-the-year";
import { storyPanel } from "~/utils/story-panel";
import { wrapForDay } from "~/components/GiftWrap";
import { StoryAlbumPage, StoryGiftPage } from "~/components/StoryPage";

export const meta = previewMeta();

/**
 * The story is a page of its own, not an overlay: the root layout drops the
 * site header and paints the body in `pageColor`, which Safari also uses for
 * its toolbars (and the iPhone Duo's side strip).
 */
export const handle = { immersive: true };

/**
 * One album per page. The slides run from #25 to the most recent reveal, then
 * a wrapped gift for the next album while the countdown is still going.
 */
export const loader = async ({ params, request }: LoaderFunctionArgs) => {
  const year = Number(params.year);
  if (!Number.isInteger(year)) return redirect("/music");

  const albumParam = new URL(request.url).searchParams.get("album");
  const requestedRank = albumParam ? parseInt(albumParam) : NaN;

  const { data: albums, error } = await supabase
    .from("albums_of_the_year")
    .select("*")
    .eq("year", year)
    .order("rank", { ascending: false })
    .limit(25);

  if (error || !albums || albums.length === 0) return redirect("/music");

  const now = createNewDateInTimeZone("America/New_York");
  const revealed = albums.filter((a) => isCountdownAlbumRevealed(a.year, a.rank, now));
  const hiddenRanks = albums.filter((a) => !revealed.includes(a)).map((a) => a.rank);
  const giftRank = hiddenRanks.length > 0 ? Math.max(...hiddenRanks) : null;

  const slides = [...revealed.map((a) => a.rank), ...(giftRank ? [giftRank] : [])];
  let index = slides.indexOf(requestedRank);
  // A link to an album that hasn't opened yet lands on the wrapped gift.
  if (index < 0) index = hiddenRanks.includes(requestedRank) ? slides.length - 1 : 0;

  const rank = slides[index];
  const album = revealed.find((a) => a.rank === rank) ?? null;
  const next = revealed.find((a) => a.rank === slides[index + 1]) ?? null;
  const href = (r: number) => `/music/story/${year}?album=${r}`;
  const panel = album ? storyPanel(album.panel_color) : null;

  const preview = await (Number.isFinite(requestedRank)
    ? getPreview(request, "top-25-album", { year, rank: requestedRank })
    : getPreview(request, "top-25", { year }));

  return {
    preview,
    year,
    total: slides.length,
    index,
    // Only revealed albums are sent to the browser.
    album,
    giftRank: album ? null : rank,
    panel,
    pageColor: panel ? panel.panel : wrapForDay(countdownRevealDay(rank)).base,
    prevHref: index > 0 ? href(slides[index - 1]) : null,
    nextHref: index < slides.length - 1 ? href(slides[index + 1]) : null,
    nextArt: next?.album_art_url ?? null,
    closeHref: `/music?year=${year}`,
    shareUrl: `https://austinzani.dev${href(rank)}`,
  };
};

const MIN_SWIPE = 50;

export default function MusicStory() {
  const data = useLoaderData<typeof loader>();
  const { prevHref, nextHref, nextArt, closeHref } = data;

  // Each slide is a full page load, not a client-side navigation: Safari only
  // re-reads the colour under its address bar when a document loads, so a
  // client transition would leave the previous album's colour there.
  // `replace` keeps slides out of history, so Back leaves the story.
  const goPrev = useCallback(
    () => (prevHref ? window.location.replace(prevHref) : window.location.assign(closeHref)),
    [prevHref, closeHref]
  );
  const goNext = useCallback(() => {
    if (nextHref) window.location.replace(nextHref);
  }, [nextHref]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight") goNext();
      else if (e.key === "ArrowLeft") goPrev();
      else if (e.key === "Escape") window.location.assign(closeHref);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [goNext, goPrev, closeHref]);

  // Warm the next cover so tapping through feels instant.
  useEffect(() => {
    if (nextArt) new Image().src = nextArt;
  }, [nextArt]);

  // Horizontal swipes page through; vertical drags are left to scrolling.
  const touchStart = useRef<{ x: number; y: number } | null>(null);
  const onTouchStart = (e: React.TouchEvent) => {
    touchStart.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
  };
  const onTouchEnd = (e: React.TouchEvent) => {
    const start = touchStart.current;
    touchStart.current = null;
    if (!start) return;
    const dx = e.changedTouches[0].clientX - start.x;
    const dy = e.changedTouches[0].clientY - start.y;
    if (Math.abs(dx) < MIN_SWIPE || Math.abs(dx) < Math.abs(dy) * 1.5) return;
    if (dx < 0) goNext();
    else goPrev();
  };

  const chrome = { total: data.total, current: data.index, closeHref };

  return (
    <div onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}>
      {data.album && data.panel ? (
        <StoryAlbumPage
          {...chrome}
          album={data.album}
          panel={data.panel}
          shareUrl={data.shareUrl}
          onPrev={goPrev}
          onNext={goNext}
        />
      ) : data.giftRank ? (
        <StoryGiftPage {...chrome} rank={data.giftRank} year={data.year} onPrev={goPrev} />
      ) : null}
    </div>
  );
}
