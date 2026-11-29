import type { LoaderFunctionArgs } from "@remix-run/node";
import { renderPreviewImage } from "~/og/index.server";

/** GET /og/<card>.png?… — the share image for one card. See app/og/README.md. */
export const loader = async ({ params, request }: LoaderFunctionArgs) => {
  const id = (params.card ?? "").replace(/\.png$/, "");
  const url = new URL(request.url);
  try {
    const result = await renderPreviewImage(id, url.searchParams, url.origin);
    if (!result) return new Response("Unknown preview", { status: 404 });
    return new Response(result.png, {
      headers: {
        "Content-Type": "image/png",
        "Cache-Control": `public, max-age=${Math.min(result.seconds, 3600)}, s-maxage=${result.seconds}, stale-while-revalidate=${result.seconds * 7}`,
      },
    });
  } catch (error) {
    console.error(`[og] ${id} render failed`, error);
    return new Response("Preview failed", { status: 500 });
  }
};
