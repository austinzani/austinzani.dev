import type { MetaDescriptor } from "@remix-run/node";
import type { Preview } from "./types";

type MetaArgs = {
  data?: unknown;
  matches?: Array<{ id: string; data?: unknown }>;
};

function previewFrom(value: unknown): Preview | null {
  if (value && typeof value === "object" && "preview" in value) {
    return ((value as { preview?: Preview | null }).preview ?? null) as Preview | null;
  }
  return null;
}

/** Open Graph + Twitter tags for a preview built by getPreview. */
export function previewTags(preview: Preview, pageTitle = preview.title): MetaDescriptor[] {
  return [
    { title: pageTitle },
    { name: "description", content: preview.description },
    { property: "og:site_name", content: "austinzani.dev" },
    { property: "og:type", content: "website" },
    { property: "og:url", content: preview.url },
    { property: "og:title", content: preview.title },
    { property: "og:description", content: preview.description },
    { property: "og:image", content: preview.image },
    { property: "og:image:type", content: "image/png" },
    { property: "og:image:width", content: "1200" },
    { property: "og:image:height", content: "630" },
    { property: "og:image:alt", content: preview.imageAlt },
    { name: "twitter:card", content: "summary_large_image" },
    { name: "twitter:title", content: preview.title },
    { name: "twitter:description", content: preview.description },
    { name: "twitter:image", content: preview.image },
  ];
}

/**
 * The `meta` export for any route whose loader returns `{ preview }`.
 * Falls back to the root loader's preview (the home card).
 *
 *   export const meta = previewMeta();
 *   export const meta = previewMeta("Tour de Sport | Fantasy Football");
 */
export function previewMeta(pageTitle?: string | ((preview: Preview) => string)) {
  return ({ data, matches }: MetaArgs): MetaDescriptor[] => {
    const preview =
      previewFrom(data) ??
      previewFrom(matches?.find((match) => match.id === "root")?.data);
    if (!preview) return [{ title: "austinzani.dev" }];
    const title = typeof pageTitle === "function" ? pageTitle(preview) : pageTitle;
    return previewTags(preview, title ?? preview.title);
  };
}
