import { useState, useEffect, useRef } from "react";
import { Database } from "../../../db_types";
import IconButton from "../IconButton";
import GiftWrap from "../GiftWrap";
import { createNewDateInTimeZone } from "~/utils/helpers";

/** "3d 4h", "6h 29m", "12m" until midnight Eastern on Dec `day`. */
const formatUntil = (ms: number) => {
  const mins = Math.ceil(ms / 60000);
  const d = Math.floor(mins / 1440);
  const h = Math.floor((mins % 1440) / 60);
  const m = mins % 60;
  if (d > 0) return `${d}d ${h}h`;
  if (h > 0) return `${h}h ${m}m`;
  return `${m}m`;
};

// Rendered client-side only so server and browser clocks can't disagree.
const RevealCountdown = ({ year, day }: { year: number; day: number }) => {
  const [label, setLabel] = useState<string | null>(null);

  useEffect(() => {
    const tick = () => {
      // Both dates are Eastern wall-clock times, so the difference is right.
      const now = createNewDateInTimeZone("America/New_York");
      const ms = new Date(year, 11, day).getTime() - now.getTime();
      setLabel(ms > 0 ? `Opens in ${formatUntil(ms)}` : "Opening now - refresh");
    };
    tick();
    const id = window.setInterval(tick, 30_000);
    return () => window.clearInterval(id);
  }, [year, day]);

  if (!label) return null;
  return (
    <span className="mt-4 inline-flex items-center gap-1.5 rounded-full border border-white/25 bg-white/10 px-3 py-1.5 font-mono text-[11px] font-semibold uppercase tracking-[0.08em] text-white">
      <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" aria-hidden="true">
        <circle cx="12" cy="13" r="8" />
        <path d="M12 9v4l2.5 2M10 2h4" />
      </svg>
      {label}
    </span>
  );
};

type AlbumRow = Database["public"]["Tables"]["albums_of_the_year"]["Row"];

interface AlbumStorySlideProps {
  album: AlbumRow | null;
  isComingSoon: boolean;
  nextToReveal: number | null;
  year: number;
}

const AlbumStorySlide = ({
  album,
  isComingSoon,
  nextToReveal,
  year,
}: AlbumStorySlideProps) => {
  // Sharing functionality - must be client-side only to avoid hydration mismatch
  const [canShare, setCanShare] = useState(false);
  const [shareObject, setShareObject] = useState<ShareData>({});
  const [showBlurbModal, setShowBlurbModal] = useState(false);
  const [isBlurbClamped, setIsBlurbClamped] = useState(false);
  const blurbRef = useRef<HTMLParagraphElement>(null);

  // Check if the blurb text is actually clamped (overflowing)
  useEffect(() => {
    const checkClamped = () => {
      if (blurbRef.current) {
        const isClamped = blurbRef.current.scrollHeight > blurbRef.current.clientHeight;
        setIsBlurbClamped(isClamped);
      }
    };

    checkClamped();
    // Recheck on resize
    window.addEventListener("resize", checkClamped);
    return () => window.removeEventListener("resize", checkClamped);
  }, [album?.blurb]);

  useEffect(() => {
    if (album) {
      try {
        if (
          typeof navigator !== "undefined" &&
          typeof navigator.share !== "undefined" &&
          typeof navigator.canShare === "function"
        ) {
          const shareData = {
            title: `${album.album} by ${album.artist}`,
            url: `https://austinzani.dev/music/story/${album.year}?album=${album.rank}`,
          };
          setShareObject(shareData);
          setCanShare(navigator.canShare(shareData));
        }
      } catch {
        setCanShare(false);
      }
    }
  }, [album]);

  if (isComingSoon) {
    if (!nextToReveal) return null;
    const day = 26 - nextToReveal;
    const weekday = new Date(year, 11, day).toLocaleDateString("en-US", {
      weekday: "short",
    });
    const remaining = nextToReveal - 1;

    return (
      <div className="w-full max-w-[400px] flex flex-col items-center pointer-events-none">
        {/* Card - matches revealed album card style */}
        <div className="w-[75%] max-w-[320px] bg-white dark:bg-zinc-900 rounded-2xl shadow-xl overflow-hidden p-4">
          <div className="w-full aspect-square mb-3 overflow-hidden rounded-lg shadow-md">
            <GiftWrap day={day} className="block h-full w-full" />
          </div>
          <div className="text-center">
            <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-gray-500 dark:text-gray-400">
              Still wrapped
            </p>
            <h2 className="text-lg font-medium text-gray-900 dark:text-white">
              Opens {weekday}, Dec {day}
            </h2>
          </div>
        </div>

        {/* Outside card text - matches revealed album style */}
        <h1 className="text-xl font-bold text-center text-white mt-4 mb-2 drop-shadow-lg">
          Album #{nextToReveal}
        </h1>
        <p className="text-white/90 text-sm leading-relaxed text-center drop-shadow">
          Unwraps at midnight Eastern.
          <br />
          {remaining > 0
            ? `${remaining} more to go in Austin's ${year} countdown.`
            : `The last one in Austin's ${year} countdown.`}
        </p>
        <RevealCountdown year={year} day={day} />
      </div>
    );
  }

  if (!album) {
    return null;
  }

  return (
    <div className="w-full max-w-[400px] flex flex-col items-center pointer-events-none">
      {/* Card - contains only artwork, artist, album, platform label */}
      <div className="w-[75%] max-w-[320px] bg-white dark:bg-zinc-900 rounded-2xl shadow-xl overflow-hidden p-4">
        {/* Album artwork */}
        <div className="w-full aspect-square mb-3 relative">
          <img
            src={album.album_art_url}
            alt={`${album.album} album artwork`}
            className="w-full h-full object-cover rounded-lg shadow-md"
          />
        </div>

        {/* Album info inside card */}
        <div className="text-center">
          <p className="text-sm text-gray-500 dark:text-gray-400">
            {album.artist}
          </p>
          <h2 className="text-lg font-medium text-gray-900 dark:text-white">
            {album.album}
          </h2>
        </div>
      </div>

      {/* Outside card - rank/title, blurb, buttons */}
      <h1 className="text-xl font-bold text-center text-white mt-4 mb-2 drop-shadow-lg">
        {album.rank}. {album.artist}: {album.album}
      </h1>

      {/* Blurb with Read More - uses CSS line-clamp for consistent height */}
      {album.blurb && (
        <div className="text-center mb-4 px-2">
          <p
            ref={blurbRef}
            className="text-white/90 text-sm leading-relaxed drop-shadow line-clamp-6"
          >
            {album.blurb}
          </p>
          {isBlurbClamped && (
            <button
              onClick={(e) => {
                e.stopPropagation();
                setShowBlurbModal(true);
              }}
              className="text-blue-400 text-sm mt-2 font-medium hover:underline pointer-events-auto"
            >
              Read more
            </button>
          )}
        </div>
      )}

      {/* Action buttons */}
      <div className="flex justify-center gap-2 pointer-events-auto">
        <IconButton
          link={album.apple_link}
          icon="apple"
          iconPrefix="fab"
          label="Apple Music"
          className="text-white"
        />
        <IconButton
          link={album.spotify_link}
          icon="spotify"
          iconPrefix="fab"
          label="Spotify"
          className="text-white"
        />
        {album.vinyl_link && (
          <IconButton
            link={album.vinyl_link}
            icon="record-vinyl"
            label="Vinyl"
            className="text-white"
          />
        )}
        {canShare && (
          <IconButton
            onClick={() => {
              navigator.share(shareObject);
            }}
            icon="share"
            label="Share"
            className="text-white"
          />
        )}
      </div>

      {/* Read More Modal */}
      {showBlurbModal && (
        <div
          className="fixed inset-0 z-[60] flex items-end justify-center pointer-events-auto"
          onClick={() => setShowBlurbModal(false)}
        >
          {/* Backdrop */}
          <div className="absolute inset-0 bg-black/60" />

          {/* Modal Content */}
          <div
            className="relative bg-white dark:bg-zinc-900 rounded-t-2xl w-full max-w-[500px] max-h-[80vh] overflow-y-auto animate-slide-up"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header with close button */}
            <div className="sticky top-0 bg-white dark:bg-zinc-900 px-6 pt-6 pb-4 border-b border-gray-200 dark:border-zinc-700">
              <button
                onClick={() => setShowBlurbModal(false)}
                className="absolute top-4 right-4 w-8 h-8 flex items-center justify-center text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200 transition-colors"
                aria-label="Close"
              >
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  fill="none"
                  viewBox="0 0 24 24"
                  strokeWidth={2}
                  stroke="currentColor"
                  className="w-6 h-6"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M6 18L18 6M6 6l12 12"
                  />
                </svg>
              </button>
              <h3 className="text-lg font-bold text-gray-900 dark:text-white pr-8">
                {album.rank}. {album.album}
              </h3>
              <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
                {album.artist}
              </p>
            </div>

            {/* Full blurb */}
            <div className="px-6 py-4">
              <p className="text-gray-700 dark:text-gray-300 leading-relaxed">
                {album.blurb}
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default AlbumStorySlide;
