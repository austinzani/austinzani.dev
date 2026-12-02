import { useEffect, useState } from "react";
import type { IconName, IconPrefix } from "@fortawesome/fontawesome-svg-core";
import Icon from "~/components/Icon";
import LazyImage from "~/components/LazyImage";
import Modal from "~/components/Modal";

export type AlbumModalDetails = {
  title: string;
  artist: string;
  artworkUrl: string;
  eyebrow?: string;
  blurb?: string | null;
  appleMusicUrl?: string | null;
  spotifyUrl?: string | null;
  vinylUrl?: string | null;
  shareUrl?: string | null;
};

type AlbumModalProps = {
  album: AlbumModalDetails | null;
  onClose: () => void;
};

type Action = {
  key: string;
  label: string;
  ariaLabel: string;
  icon: IconName;
  iconPrefix?: IconPrefix;
  className: string;
  href?: string;
  onClick?: () => void;
};

const tileClassName =
  "flex h-[52px] items-center justify-center rounded-[10px] transition active:scale-95";

const AlbumModal = ({ album, onClose }: AlbumModalProps) => {
  const [copied, setCopied] = useState(false);

  useEffect(() => setCopied(false), [album]);

  const shareUrl = album?.shareUrl?.startsWith("http")
    ? album.shareUrl
    : album?.shareUrl
    ? `https://austinzani.dev${album.shareUrl}`
    : null;

  // Prefer the native share sheet; copy the link where there isn't one.
  const share = async () => {
    if (!album || !shareUrl) return;
    if (typeof navigator.share === "function") {
      try {
        await navigator.share({
          title: `${album.title} by ${album.artist}`,
          url: shareUrl,
        });
      } catch {
        // Dismissing the sheet throws; nothing to do.
      }
      return;
    }
    await navigator.clipboard?.writeText(shareUrl);
    setCopied(true);
  };

  const actions: Action[] = [];
  if (album?.appleMusicUrl) {
    actions.push({
      key: "apple",
      label: "Apple",
      ariaLabel: "Listen on Apple Music",
      icon: "apple",
      iconPrefix: "fab",
      className: "border-[1.5px] border-ink bg-surface text-ink",
      href: album.appleMusicUrl,
    });
  }
  if (album?.spotifyUrl) {
    actions.push({
      key: "spotify",
      label: "Spotify",
      ariaLabel: "Listen on Spotify",
      icon: "spotify",
      iconPrefix: "fab",
      className: "bg-[#1DB954] text-black",
      href: album.spotifyUrl,
    });
  }
  if (album?.vinylUrl) {
    actions.push({
      key: "vinyl",
      label: "Vinyl",
      ariaLabel: "Buy on vinyl",
      icon: "record-vinyl",
      className: "bg-ink text-paper",
      href: album.vinylUrl,
    });
  }
  if (shareUrl) {
    actions.push({
      key: "share",
      label: copied ? "Copied" : "Share",
      ariaLabel: "Share this album",
      icon: "arrow-up-from-bracket",
      className: "bg-[#ff8200] text-[#19130d]",
      onClick: share,
    });
  }

  const columns = {
    gridTemplateColumns: `repeat(${actions.length}, minmax(0, 1fr))`,
  };

  return (
    <Modal isOpen={Boolean(album)} closeModal={onClose}>
      {album ? (
        <div className="relative flex max-h-[calc(90dvh-1rem)] w-[min(88vw,24rem)] flex-col overflow-hidden rounded-[10px] bg-surface">
          <button
            type="button"
            onClick={onClose}
            className="absolute right-3 top-3 z-10 flex h-9 w-9 items-center justify-center rounded-full border border-line-muted bg-surface font-mono text-lg font-black leading-none text-ink shadow-md transition hover:border-line hover:bg-paper-muted"
            aria-label="Close album details"
          >
            ×
          </button>
          <div className="min-h-0 overflow-y-auto p-6">
            <LazyImage
              src={album.artworkUrl}
              alt={`${album.title} album artwork`}
              className="h-full w-full object-cover"
              containerClassName="mb-4 aspect-square overflow-hidden rounded-lg bg-paper-muted"
            />
            {album.eyebrow ? (
              <p className="mb-2 font-mono text-xs font-semibold uppercase tracking-[0.06em] text-accent">
                {album.eyebrow}
              </p>
            ) : null}
            <h2 className="font-display text-4xl leading-none">
              {album.title}
            </h2>
            <p className="mt-2 text-sm font-medium text-ink-muted">
              {album.artist}
            </p>
            {album.blurb ? (
              <p className="mt-4 border-l-2 border-accent pl-3 text-sm leading-relaxed text-ink-muted">
                {album.blurb}
              </p>
            ) : null}
            {actions.length > 0 ? (
              <div className="mt-5">
                <div className="grid gap-2.5" style={columns}>
                  {actions.map((action) =>
                    action.href ? (
                      <a
                        key={action.key}
                        href={action.href}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={action.ariaLabel}
                        className={`${tileClassName} ${action.className}`}
                      >
                        <Icon
                          name={action.icon}
                          prefix={action.iconPrefix}
                          className="h-6 w-6"
                        />
                      </a>
                    ) : (
                      <button
                        key={action.key}
                        type="button"
                        onClick={action.onClick}
                        aria-label={action.ariaLabel}
                        className={`${tileClassName} ${action.className}`}
                      >
                        <Icon
                          name={action.icon}
                          prefix={action.iconPrefix}
                          className="h-6 w-6"
                        />
                      </button>
                    )
                  )}
                </div>
                <div
                  className="mt-1.5 grid gap-2.5 text-center"
                  style={columns}
                  aria-hidden="true"
                >
                  {actions.map((action) => (
                    <span
                      key={action.key}
                      className="font-mono text-[10px] font-semibold uppercase tracking-[0.06em] text-ink-muted"
                    >
                      {action.label}
                    </span>
                  ))}
                </div>
              </div>
            ) : null}
          </div>
        </div>
      ) : null}
    </Modal>
  );
};

export default AlbumModal;
