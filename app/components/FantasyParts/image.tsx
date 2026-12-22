import { useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { useFantasyLeague } from "./use-fantasy-league";

type FantasyImageProps = {
  path: string | null;
  alt: string;
  className: string;
  /** Shown when there is no image or it can't load. */
  fallback: ReactNode;
};

export function FantasyImage({ path, alt, className, fallback }: FantasyImageProps) {
  const { imageUrl } = useFantasyLeague();
  const src = imageUrl(path);
  const ref = useRef<HTMLImageElement>(null);
  const [failedSrc, setFailedSrc] = useState<string | null>(null);

  // An image can fail before React is listening for it.
  useEffect(() => {
    const image = ref.current;
    if (image?.complete && image.naturalWidth === 0) setFailedSrc(src);
  }, [src]);

  if (!src || src === failedSrc) return <>{fallback}</>;
  return (
    <img
      ref={ref}
      src={src}
      alt={alt}
      loading="lazy"
      decoding="async"
      onError={() => setFailedSrc(src)}
      className={className}
    />
  );
}
