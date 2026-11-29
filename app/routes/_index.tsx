import { Link, useLoaderData } from "@remix-run/react";
import type { ReactNode } from "react";
import memojiWave from "~/images/memoji_2.png";
import { latestRevealedCountdownYear } from "~/utils/album-of-the-year";
import { createNewDateInTimeZone } from "~/utils/helpers";
import { getLeagueStats } from "~/utils/league-stats.server";
import supabase from "~/utils/supabase";

export const loader = async () => {
  const countdownYear = latestRevealedCountdownYear(
    createNewDateInTimeZone("America/New_York")
  );

  const [leagueStats, albumResponse] = await Promise.all([
    getLeagueStats(),
    supabase
      .from("albums_of_the_year")
      .select("year, album, artist, album_art_url")
      .eq("rank", 1)
      .lte("year", countdownYear)
      .order("year", { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);

  // years[0] is the "All Time" option; the rest are newest first.
  const latestSeason = leagueStats.years[1]?.value ?? null;

  return {
    seasonCount: leagueStats.seasonCount,
    champion: leagueStats.latestChampionFirstName,
    championYear: latestSeason,
    albumOfTheYear: albumResponse.error ? null : albumResponse.data,
  };
};

const teams = [
  { name: "Cincinnati Bengals", logo: "/images/teams/bengals.png", rotate: "-rotate-[7deg]" },
  { name: "Boston Celtics", logo: "/images/teams/celtics.png", rotate: "rotate-[6deg]" },
  { name: "UC Bearcats", logo: "/images/teams/bearcats.png", rotate: "-rotate-[3deg]" },
  { name: "UT Vols", logo: "/images/teams/vols.png", rotate: "rotate-[5deg]" },
  { name: "FC Cincinnati", logo: "/images/teams/fc-cincinnati.png", rotate: "-rotate-[6deg]" },
  { name: "Cincinnati Reds", logo: "/images/teams/reds.png", rotate: "rotate-[4deg]" },
];

const apps = [
  { name: "Spritz", icon: "https://www.usespritz.app/assets/brand/app-icon-320.png" },
  { name: "Tides", icon: "https://www.usetides.app/app-icon.png" },
];

type TicketProps = {
  to: string;
  eyebrow: string;
  title: string;
  description: string;
  action: string;
  className: string;
  mutedClassName: string;
  actionClassName: string;
  stubClassName: string;
  stub: ReactNode;
};

const Ticket = ({
  to,
  eyebrow,
  title,
  description,
  action,
  className,
  mutedClassName,
  actionClassName,
  stubClassName,
  stub,
}: TicketProps) => (
  <Link
    to={to}
    prefetch="intent"
    className={`relative grid min-h-[230px] grid-cols-1 rounded border border-dashed transition hover:-translate-y-1 min-[520px]:grid-cols-[minmax(0,1fr)_190px] ${className}`}
  >
    <span className="absolute right-[181px] top-[-9px] hidden h-[18px] w-[18px] rounded-full bg-paper min-[520px]:block" />
    <span className="absolute bottom-[-9px] right-[181px] hidden h-[18px] w-[18px] rounded-full bg-paper min-[520px]:block" />
    <div className="flex flex-col gap-2.5 p-6 pt-[26px]">
      <p className={`font-mono text-xs font-semibold uppercase tracking-[0.1em] ${mutedClassName}`}>
        {eyebrow}
      </p>
      <h3 className="zine-ticket-title">{title}</h3>
      <p className="max-w-xs text-[14.5px] leading-[1.55]">{description}</p>
      <p className={`mt-auto pt-2 font-mono text-xs font-semibold uppercase tracking-[0.08em] ${actionClassName}`}>
        {action}
      </p>
    </div>
    <div
      className={`flex flex-col justify-between gap-2.5 border-t-2 border-dashed px-5 py-[22px] min-[520px]:border-l-2 min-[520px]:border-t-0 ${stubClassName}`}
    >
      {stub}
    </div>
  </Link>
);

const StubLabel = ({ children, className }: { children: ReactNode; className: string }) => (
  <p className={`font-mono text-[10.5px] font-semibold uppercase tracking-[0.1em] ${className}`}>
    {children}
  </p>
);

export default function Index() {
  const { seasonCount, champion, championYear, albumOfTheYear } =
    useLoaderData<typeof loader>();

  return (
    <div className="w-full px-[clamp(18px,5vw,64px)] py-[clamp(56px,8vw,110px)] pb-[clamp(60px,8vw,100px)]">
      <div>
        <section className="mb-12 grid items-center gap-8 md:grid-cols-[minmax(0,1fr)_auto]">
          <div>
            <p className="zine-kicker mb-[18px] flex items-center gap-[0.4em]">
              <svg
                aria-hidden="true"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth={2.25}
                strokeLinecap="round"
                strokeLinejoin="round"
                className="h-[1.1em] w-[1.1em] flex-shrink-0"
              >
                <path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21Z" />
                <circle cx="12" cy="9.5" r="2.5" />
              </svg>
              Cincinnati, OH
            </p>
            <h1 className="zine-page-title mb-1">Austin Zani</h1>
            <h2 className="zine-subtitle mb-[30px]">Husband. Father. Bearcat. Builder.</h2>
            <p className="zine-lede max-w-3xl">
              Software developer in Cincinnati raising three kids, chasing a fantasy
              football title I never win, and ranking every album I’ve ever loved.
              This site is the record of all of it.
            </p>
          </div>
          <div className="flex h-[clamp(180px,22vw,260px)] w-[clamp(180px,22vw,260px)] items-end justify-center justify-self-center overflow-hidden rounded-full border-2 border-ink bg-paper-muted">
            <img src={memojiWave} alt="Austin’s memoji, waving" className="block w-[92%]" />
          </div>
        </section>

        <div className="mb-14 grid grid-cols-1 gap-5 md:grid-cols-2">
          <Ticket
            to="/about"
            eyebrow="01 — About"
            title="Who I Am"
            description="Family, the day job, and the story so far."
            action="Read More →"
            className="border-line-muted bg-paper-muted text-ink"
            mutedClassName="text-ink-muted"
            actionClassName="text-accent"
            stubClassName="border-line-muted"
            stub={
              <>
                <StubLabel className="text-ink-muted">Rooting for</StubLabel>
                <div className="grid w-fit grid-cols-[repeat(3,46px)] gap-x-1.5 gap-y-2.5">
                  {teams.map((team) => (
                    <span
                      key={team.name}
                      title={team.name}
                      className={`flex h-[46px] w-[46px] items-center justify-center rounded-full border-2 border-ink bg-[#fffdf8] shadow-[2px_2px_0_var(--color-line-muted)] ${team.rotate}`}
                    >
                      <img src={team.logo} alt={`${team.name} logo`} className="h-8 w-8 object-contain" />
                    </span>
                  ))}
                </div>
                <p className="font-mono text-[11px] text-ink-muted">Bengals season tickets</p>
              </>
            }
          />

          <Ticket
            to="/about#work"
            eyebrow="02 — Work"
            title="Things I Build"
            description="Two iOS apps, plus things I made for my kids and friends."
            action="See The Work →"
            className="border-line-muted bg-paper text-ink"
            mutedClassName="text-ink-muted"
            actionClassName="text-accent"
            stubClassName="border-line-muted"
            stub={
              <>
                <StubLabel className="text-ink-muted">On the App Store</StubLabel>
                <div className="flex flex-col gap-2.5">
                  {apps.map((app) => (
                    <span key={app.name} className="flex items-center gap-2.5">
                      <img src={app.icon} alt="" className="h-9 w-9 rounded-[9px]" />
                      <span className="font-display text-[26px] leading-none">{app.name}</span>
                    </span>
                  ))}
                </div>
                <p className="font-mono text-[11px] text-ink-muted">Plus side quests</p>
              </>
            }
          />

          <Ticket
            to="/fantasy_football"
            eyebrow="03 — League"
            title="Fantasy Football"
            description={`${seasonCount} seasons of standings, records & grudges.`}
            action="Enter The Archive →"
            className="border-zinc-700 bg-black text-white"
            mutedClassName="text-zinc-400"
            actionClassName="text-[#ffa64d]"
            stubClassName="border-zinc-700"
            stub={
              champion ? (
                <>
                  <StubLabel className="text-zinc-400">Defending champ</StubLabel>
                  <p className="font-display text-[44px] leading-none">{champion}</p>
                  <p className="font-mono text-[11px] text-zinc-400">
                    {championYear ? `${championYear} title` : null}
                  </p>
                </>
              ) : (
                <>
                  <StubLabel className="text-zinc-400">Seasons</StubLabel>
                  <p className="font-display text-[44px] leading-none">{seasonCount}</p>
                </>
              )
            }
          />

          <Ticket
            to="/music"
            eyebrow="04 — Crate"
            title="Music"
            description="Top 100 albums & the annual countdown."
            action="Browse The Crate →"
            className="border-[#a35300] bg-accent text-[#2a1300]"
            mutedClassName="text-[#5c2e00]"
            actionClassName="text-white"
            stubClassName="border-[#a35300]"
            stub={
              albumOfTheYear ? (
                <>
                  <StubLabel className="text-[#5c2e00]">#1 of {albumOfTheYear.year}</StubLabel>
                  <img
                    src={albumOfTheYear.album_art_url}
                    alt={`${albumOfTheYear.album} by ${albumOfTheYear.artist}, album cover`}
                    className="aspect-square w-full max-w-[150px] rounded-sm object-cover"
                  />
                  <p className="font-mono text-[11px] font-semibold">
                    {albumOfTheYear.album} — {albumOfTheYear.artist}
                  </p>
                </>
              ) : (
                <>
                  <StubLabel className="text-[#5c2e00]">The crate</StubLabel>
                  <p className="font-display text-[44px] leading-none">Top 100</p>
                </>
              )
            }
          />
        </div>

        <footer className="flex flex-wrap items-center gap-x-7 gap-y-4 border-t border-dashed border-line-muted pt-[22px]">
          <a className="home-footer-link" href="https://mastodon.social/@zaniad">
            Mastodon
          </a>
          <a className="home-footer-link" href="https://github.com/austinzani">
            Github
          </a>
          <a className="home-footer-link" href="https://www.linkedin.com/in/zaniad/">
            LinkedIn
          </a>
          <a className="home-footer-link" href="mailto:austinzani@gmail.com">
            Email
          </a>
          <span className="ml-auto font-mono text-[11px] text-zinc-500">Cincinnati, OH</span>
        </footer>
      </div>
    </div>
  );
}
