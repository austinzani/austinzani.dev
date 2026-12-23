import type { ReactElement } from "react";

/** What a route's loader hands to `previewMeta`. Safe to send to the client. */
export type Preview = {
  title: string;
  description: string;
  /** Absolute URL of the 1200×630 PNG. */
  image: string;
  imageAlt: string;
  /** Absolute URL of the page being shared. */
  url: string;
};

export type PreviewText = {
  title: string;
  description: string;
  /** Alt text for the image; defaults to the title. */
  alt?: string;
};

export type RenderContext = {
  /** Fetches an image (absolute or site-relative) as a data URI, or null on failure. */
  image: (url: string | null | undefined) => Promise<string | null>;
  origin: string;
};

/**
 * One link preview. Each lives in app/og/cards/<id>.tsx.
 *
 * `load` reads the card's own query params (the same ones the route passes to
 * getPreview) and returns null when there is nothing to show, which falls
 * back to `fallback`. It runs twice per share: once in the page loader for
 * the text, once in /og/<id>.png for the image.
 */
export type PreviewCard<Data> = {
  load: (params: URLSearchParams) => Promise<Data | null>;
  text: (data: Data) => PreviewText;
  render: (data: Data, context: RenderContext) => Promise<ReactElement> | ReactElement;
  /** CDN cache for the PNG. Defaults to a day. */
  cacheSeconds?: number | ((data: Data) => number);
  fallback?: string;
  /** Params the fallback card needs too, like the year. The rest are dropped. */
  fallbackParams?: string[];
};

export function defineCard<Data>(card: PreviewCard<Data>): PreviewCard<Data> {
  return card;
}
