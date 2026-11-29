import type { LoaderFunctionArgs } from "@remix-run/node";
import { getPreview } from "~/og/index.server";
import { previewMeta } from "~/og/meta";
import type { ReactNode } from "react";

export const loader = async ({ request }: LoaderFunctionArgs) => ({
  preview: await getPreview(request, "about"),
});

export const meta = previewMeta();

const teams = [
  { name: "Boston Celtics", logo: "/images/teams/celtics.png", rotate: "-rotate-[8deg]" },
  { name: "Cincinnati Bengals", logo: "/images/teams/bengals.png", rotate: "rotate-[6deg]" },
  { name: "UC Bearcats", logo: "/images/teams/bearcats.png", rotate: "-rotate-[3deg]" },
  { name: "UT Vols", logo: "/images/teams/vols.png", rotate: "rotate-[9deg]" },
  { name: "FC Cincinnati", logo: "/images/teams/fc-cincinnati.png", rotate: "-rotate-[6deg]" },
  { name: "Cincinnati Reds", logo: "/images/teams/reds.png", rotate: "rotate-[4deg]" },
  { name: "Newcastle United", logo: "/images/teams/newcastle.png", rotate: "-rotate-[10deg]" },
];

const sideQuests = [
  { name: "Power Hour", note: "60 clips in, one draft-night video out." },
  { name: "Zen Tab Expiry", note: "Archives tabs I ignore for 24 hours." },
  { name: "SVG Factory", note: "Custom SF Symbols for Spritz." },
  { name: "Curtain hooks", note: "3D printed, designed with AI." },
];

/** The tag that hangs off the top-left corner of each card on the board. */
const HangTag = ({ children, className }: { children: ReactNode; className: string }) => (
  <span className={`about-hang ${className}`}>{children}</span>
);

const Stamp = ({ children, className }: { children: ReactNode; className: string }) => (
  <span className={`about-stamp ${className}`}>{children}</span>
);

const Act = ({ href, children, className = "" }: { href: string; children: ReactNode; className?: string }) => {
  const external = href.startsWith("http");
  return (
    <a
      href={href}
      className={`about-act ${className}`}
      {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
    >
      {children}
    </a>
  );
};

const AppHeading = ({ name, icon }: { name: string; icon: string }) => (
  <div className="flex items-center gap-3">
    <img src={icon} alt="" className="h-10 w-10 rounded-[10px]" />
    <h3 className="font-display text-[34px] leading-none">{name}</h3>
  </div>
);

/** Punched holes on a ticket's short edges. */
const Notches = () => (
  <>
    <span className="absolute left-[-10px] top-1/2 h-5 w-5 -translate-y-1/2 rounded-full bg-paper" />
    <span className="absolute right-[-10px] top-1/2 h-5 w-5 -translate-y-1/2 rounded-full bg-paper" />
  </>
);

const About = () => {
  return (
    <div className="w-full px-[clamp(18px,5vw,64px)] pb-[100px] pt-[clamp(36px,7vw,96px)]">
      <article className="flex max-w-[1196px] flex-col gap-14">
        <header className="grid items-end gap-9 lg:grid-cols-2">
          <div className="flex flex-col gap-3.5">
            <p className="zine-kicker">More About Me</p>
            <h1 className="zine-page-title">Austin Zani</h1>
            <p className="zine-subtitle">Husband. Father. Bearcat. Builder.</p>
          </div>

          <div className="flex flex-col gap-4">
            <p className="text-[clamp(16px,1.4vw,19px)] leading-[1.7] text-ink-muted">
              Software developer in Cincinnati and Lead Engineer at Pay Theory.
              Husband to Cath, dad to Anderson, Quinn, and Callan. I worked at
              the Apple Store when the App Store first launched, and what people
              were building always seemed so cool. Years later I get to build
              apps for the App Store myself, which is kind of a dream. It’s a
              really cool time to be building.
            </p>
            <div className="flex flex-wrap gap-2.5">
              <span className="zine-tag -rotate-2 border-accent text-accent">Cincinnati, OH</span>
              <span className="zine-tag rotate-[1.5deg] border-ink text-ink">Vinyl Collector</span>
            </div>
            <div className="mt-1.5 flex flex-col gap-2.5">
              <div className="flex flex-wrap items-center gap-y-2 pl-1.5">
                {teams.map((team) => (
                  <span
                    key={team.name}
                    title={team.name}
                    className={`-ml-1.5 flex h-[66px] w-[66px] flex-shrink-0 items-center justify-center rounded-full border-2 border-line bg-[#fffdf8] shadow-[2px_3px_0_var(--color-line-muted)] ${team.rotate}`}
                  >
                    <img src={team.logo} alt={`${team.name} logo`} className="h-[46px] w-[46px] object-contain" />
                  </span>
                ))}
              </div>
              <p className="font-mono text-xs text-ink-muted">
                Celtics · Bengals · Bearcats · Vols · FC Cincinnati · Reds · Newcastle.
                Bengals season tickets; never miss a Celtics game.
              </p>
            </div>
          </div>
        </header>

        <div
          id="work"
          className="flex scroll-mt-8 flex-wrap items-baseline justify-between gap-4 border-t border-dashed border-line-muted pt-3.5"
        >
          <h2 className="zine-catalog-heading">The Work</h2>
          <span className="font-mono text-xs text-ink-muted">
            The day job, the apps, and things I made for people I know
          </span>
        </div>

        <div className="grid grid-cols-1 items-start gap-12 md:grid-cols-6 md:gap-x-[30px]">
          <article className="relative flex flex-col gap-4 rounded border border-dashed border-zinc-700 bg-[#0b0b0c] px-8 pb-[30px] pt-[34px] text-[#fafafa] md:col-span-6 md:-rotate-[0.4deg]">
            <HangTag className="-rotate-3 border-[#ffa64d] bg-[#0b0b0c] text-[#ffa64d]">Day job · since 2020</HangTag>
            <Notches />
            <div className="flex flex-wrap items-baseline gap-3.5">
              <h3 className="font-display text-[clamp(42px,4.6vw,64px)] leading-none">Pay Theory</h3>
              <span className="font-mono text-[13px] font-semibold text-[#ffa64d]">Lead Engineer</span>
            </div>
            <p className="max-w-[780px] text-[17px] leading-[1.65] text-zinc-300">
              I joined Pay Theory in 2020. It’s a startup, so I wear a lot of hats:
              helping partners through integrations, scoping product, managing the
              roadmap, writing code, and getting releases out the door. The best
              part is seeing every stage of how software gets made, and figuring
              out the parts I haven’t done before.
            </p>
            <div>
              <Act href="https://paytheory.com" className="text-[#fafafa]">paytheory.com →</Act>
            </div>
          </article>

          <article className="about-photo relative flex flex-col gap-3 md:col-span-3 md:rotate-1">
            <HangTag className="-rotate-2 border-ink text-ink">App · iOS</HangTag>
            <img
              src="/images/work/spritz.jpg"
              alt="Spritz on iPhone showing cocktail recipes"
              className="block aspect-[1600/686] w-full object-cover"
            />
            <div className="flex flex-wrap items-center justify-between gap-3">
              <AppHeading name="Spritz" icon="https://www.usespritz.app/assets/brand/app-icon-320.png" />
              <Stamp className="-rotate-[4deg] text-accent">App Store</Stamp>
            </div>
            <p className="text-[15px] leading-[1.55] text-ink-muted">
              A cocktail app for your home bar. It knows your bottles; Fritz, the AI
              bartender, invents the rest.
            </p>
            <div className="flex gap-[18px]">
              <Act href="https://apps.apple.com/app/id6748970457">App Store →</Act>
              <Act href="https://www.usespritz.app">usespritz.app →</Act>
            </div>
          </article>

          <article className="about-photo relative flex flex-col gap-3 md:col-span-3 md:mt-7 md:-rotate-[1.2deg]">
            <HangTag className="rotate-[2.5deg] border-ink text-ink">App · iOS</HangTag>
            <video
              src="/images/work/tides.mp4"
              poster="/images/work/tides-poster.jpg"
              autoPlay
              muted
              loop
              playsInline
              aria-label="Tides header animation: a line rises and falls through the day’s highs and lows"
              className="block aspect-[1600/686] w-full object-cover motion-reduce:hidden"
            />
            <img
              src="/images/work/tides-poster.jpg"
              alt="Tides header: a line rising and falling through the day’s highs and lows"
              className="hidden aspect-[1600/686] w-full object-cover motion-reduce:block"
            />
            <div className="flex flex-wrap items-center justify-between gap-3">
              <AppHeading name="Tides" icon="https://www.usetides.app/app-icon.png" />
              <Stamp className="rotate-3 text-accent">Tides 2.0</Stamp>
            </div>
            <p className="text-[15px] leading-[1.55] text-ink-muted">
              A highs-and-lows journal. Dictate your day; monthly recaps show you
              the patterns.
            </p>
            <div className="flex gap-[18px]">
              <Act href="https://apps.apple.com/app/id6746660968">App Store →</Act>
              <Act href="https://www.usetides.app">usetides.app →</Act>
            </div>
          </article>

          <article className="about-photo relative flex flex-col gap-2.5 md:col-span-2 md:rotate-[1.6deg]">
            <HangTag className="-rotate-3 border-accent text-accent">For the kids</HangTag>
            <img
              src="/images/work/bracket-buddy.jpg"
              alt="Bracket Buddy pick screen: Tennessee’s Smokey against SMU’s Peruna"
              className="block aspect-[1280/860] w-full object-cover"
            />
            <h3 className="font-display text-[30px] leading-none">Bracket Buddy</h3>
            <p className="text-[14.5px] leading-normal text-ink-muted">
              Built in one evening. Every March I start over from scratch to see how
              much better it gets.
            </p>
            <div className="flex gap-4">
              <Act href="https://bracket-buddy-chi.vercel.app">Play →</Act>
              <Act href="https://github.com/austinzani/bracket-buddy">Code →</Act>
            </div>
          </article>

          <article className="about-photo relative flex flex-col gap-3 md:col-span-4 md:-rotate-[0.5deg]">
            <HangTag className="rotate-2 border-accent text-accent">For my birthday</HangTag>
            <img
              src="/images/work/999-scoreboard.jpg"
              alt="The 9·9·9 scoreboard, styled like an old ballpark board"
              className="block aspect-[16/8] w-full object-cover object-top"
            />
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h3 className="font-display text-[34px] leading-none">The 9·9·9 Challenge</h3>
              <Stamp className="-rotate-3 text-ink">Open source</Stamp>
            </div>
            <p className="text-[15px] leading-[1.55] text-ink-muted">
              Nine hot dogs, nine beers, nine innings of the Reds. Everyone got an
              NFC tag; tap one reader for a hot dog, the other for a beer, and a
              Raspberry Pi kept the ballpark-style board up to date.
            </p>
            <div>
              <Act href="https://github.com/austinzani/9-9-9-Challenge">How it works →</Act>
            </div>
          </article>

          <article className="relative flex flex-col gap-3 rounded border border-dashed border-[#a35300] bg-accent px-[30px] pb-7 pt-[34px] text-[#1a0f05] md:col-span-3 md:rotate-[0.8deg]">
            <HangTag className="-rotate-2 border-[#1a0f05] bg-accent text-[#1a0f05]">Since 2011</HangTag>
            <Notches />
            <h3 className="font-display text-[44px] leading-none">The League</h3>
            <p className="text-[15.5px] leading-[1.55]">
              Town Hall rule votes, a Constitution, Tour de Sport across twelve
              sports, and a Discord bot that keeps a Reverse Jinx leaderboard. None
              of it was necessary.
            </p>
            <div>
              <a href="/fantasy_football" className="about-act border-[#1a0f05] text-[#1a0f05]">
                Enter the archive →
              </a>
            </div>
          </article>

          <article className="relative flex flex-col gap-2.5 rounded border border-dashed border-line bg-surface px-[26px] pb-6 pt-[34px] md:col-span-3 md:mt-[18px] md:-rotate-[1.4deg]">
            <HangTag className="rotate-3 border-ink text-ink">Community</HangTag>
            <p className="zine-ledger-label !text-[11.5px] tracking-[0.1em]">StartupCincy Week 2026 · Moderator</p>
            <h3 className="font-display text-[34px] leading-[1.02]">Hot Wings &amp; Hard Truths</h3>
            <p className="text-[14.5px] leading-[1.55] text-ink-muted">
              Three panelists, five sauces, harder questions with every round. I
              built the room a page for the sauce lineup. Also part of Best of Demo
              Night.
            </p>
            <div>
              <a href="/hot-wings" className="about-act">The panel page →</a>
            </div>
          </article>

          <article className="about-lined relative flex flex-col gap-2 border border-line-muted px-[22px] pb-5 pt-[34px] md:col-span-3 md:-rotate-1">
            <HangTag className="-rotate-2 border-ink text-ink">Open source</HangTag>
            <h3 className="font-display text-[30px] leading-none">graphql-doc</h3>
            <p className="text-[14.5px] leading-7">
              GraphQL docs by operation, for people and for agents. On npm.
            </p>
            <div>
              <Act href="https://github.com/Live-Every-Week-Labs/graphql-doc">Code →</Act>
            </div>
          </article>

          <article className="relative flex flex-col gap-2.5 border border-line bg-surface px-[22px] pb-[22px] pt-[34px] md:col-span-3 md:mt-3 md:rotate-[0.8deg]">
            <HangTag className="-rotate-[2.5deg] border-accent text-accent">Side quests</HangTag>
            <p className="font-display text-[19px] italic leading-tight text-accent">
              Small things I made because I wanted them to exist.
            </p>
            <ul className="flex flex-col gap-2.5 text-[14.5px] leading-[1.45]">
              {sideQuests.map((quest) => (
                <li key={quest.name}>
                  <strong>{quest.name}.</strong>{" "}
                  <span className="text-ink-muted">{quest.note}</span>
                </li>
              ))}
            </ul>
          </article>
        </div>

        <div className="flex flex-wrap justify-between gap-3 border-t border-dashed border-line-muted pt-5">
          <span className="font-mono text-[12.5px] text-ink-muted">
            Older things: trivia nights, golf games, a commissioner bot.
          </span>
          <Act href="https://github.com/austinzani">More on GitHub →</Act>
        </div>
      </article>
    </div>
  );
};

export default About;
