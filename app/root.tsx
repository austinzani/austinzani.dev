import type { LinksFunction, MetaFunction } from "@remix-run/node";
import {
  Links,
  LiveReload,
  Meta,
  Outlet,
  Scripts,
  ScrollRestoration,
  useLoaderData,
  useMatches,
} from "@remix-run/react";
import { Analytics } from "@vercel/analytics/remix";
import { Theme } from "~/utils/theme-provider";
import { getThemeSession } from "~/utils/theme.server";
import { LoaderFunction } from "@remix-run/node";
import { Accent, AccentProvider, useAccent } from "~/utils/accent-provider";
import { getAccentSession } from "~/utils/accent.server";

import {
  useTheme,
  ThemeProvider,
  NonFlashOfWrongThemeEls,
} from "~/utils/theme-provider";
import { getPreview } from "./og/index.server";
import { previewMeta } from "./og/meta";
import type { Preview } from "./og/types";

import styles from "./styles/app.css";
import globalStyles from "./styles/global.css";
import NavHeader from "./components/NavHeader";

export type LoaderData = {
  theme: Theme | null;
  accent: Accent | null;
  navMemojiIndex: number;
  preview: Preview | null;
};

export const meta = previewMeta("austinzani.dev");

export const loader: LoaderFunction = async ({ request }) => {
  const themeSession = await getThemeSession(request);
  const accentSession = await getAccentSession(request);

  const data: LoaderData = {
    theme: themeSession.getTheme(),
    accent: accentSession.getAccent(),
    navMemojiIndex: Math.floor(Math.random() * 7),
    preview: await getPreview(request, "home"),
  };

  return data;
};

// @ts-ignore
export const links: LinksFunction = () => {
  return [
    { rel: "stylesheet", href: styles },
    { rel: "stylesheet", href: globalStyles },
    {
      rel: "stylesheet",
      href: "https://fonts.googleapis.com/css2?family=Instrument+Serif:ital@0;1&family=Space+Grotesk:wght@400;500;600;700&family=IBM+Plex+Mono:wght@400;500;600;700&family=Outfit:wght@100;400;700&display=swap",
    },
    { rel: "preconnect", href: "https://fonts.googleapis.com" },
    {
      rel: "preconnect",
      href: "https://fonts.gstatic.com",
      crossOrigin: "true",
    },
    { rel: "me", href: "https://mastodon.social/@zaniad" },
  ];
};

function App() {
  const [theme] = useTheme();
  const [accent] = useAccent();
  const data = useLoaderData<LoaderData>();

  // A route with `handle.immersive` (the album story) is a full-screen page:
  // no site header or zine background, and the body takes the route's
  // `pageColor`, which Safari also uses to tint its toolbars.
  const immersive = useMatches().find(
    (m) => (m.handle as { immersive?: boolean } | undefined)?.immersive
  );
  const pageColor = (immersive?.data as { pageColor?: string } | undefined)?.pageColor;

  return (
    <html
      lang="en"
      data-accent={accent}
      // Story pages clip instead of hide: `overflow: hidden` here and on the
      // body would stop the story's sticky share dock from sticking.
      className={`w-full h-full ${immersive ? "overflow-x-clip" : "overflow-x-hidden"} ${theme || ""}`}
    >
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width,initial-scale=1" />
        {pageColor ? <meta name="theme-color" content={pageColor} /> : null}
        <Meta />
        <Links />
        <NonFlashOfWrongThemeEls ssrTheme={Boolean(data.theme)} />
      </head>
      <body
        className={
          immersive
            ? "min-h-screen w-full overflow-x-clip font-body"
            : "zine-page min-h-screen w-full overflow-x-hidden bg-paper text-ink font-body transition-colors"
        }
        style={pageColor ? { backgroundColor: pageColor } : undefined}
      >
        {immersive ? null : <NavHeader memojiIndex={data.navMemojiIndex} />}
        <main className="w-full">
          <Outlet />
        </main>
        <ScrollRestoration />
        <Scripts />
        <LiveReload />
        <Analytics />
      </body>
    </html>
  );
}

export default function AppWithProviders() {
  const data = useLoaderData<LoaderData>();

  return (
    <ThemeProvider specifiedTheme={data.theme}>
      <AccentProvider specifiedAccent={data.accent}>
        <App />
      </AccentProvider>
    </ThemeProvider>
  );
}
