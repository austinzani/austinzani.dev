import { Link } from "@remix-run/react";
import type { ButtonHTMLAttributes, ReactNode } from "react";
import { FantasyMenu } from "~/components/FantasyFootballUI";
import type { CircleManager, CircleScope } from "~/utils/fantasy/manager-circle";
import { fantasyPaths } from "~/utils/fantasy/paths";
import { ManagerCircle } from "./managers";
import { contentClass, focusClass, labelClass } from "./styles";
import { useFantasyLeague } from "./use-fantasy-league";

export type FantasySectionName = "league" | "seasons" | "managers" | "players";

type FantasyPageHeaderProps = {
  /** Which menu entry the page belongs under. */
  section: FantasySectionName;
  title: ReactNode;
  /** Small capital line above the title. */
  eyebrow?: ReactNode;
  /** One line under the title. */
  subtitle?: ReactNode;
  /** A photo and a logo on either side of the title. */
  titleStart?: ReactNode;
  titleEnd?: ReactNode;
  /** The page one step up. Leave out on the four menu pages. */
  back?: { to: string; label: string };
  /** A band under the title, like HeaderFaceOff. */
  children?: ReactNode;
};

/**
 * The black header with the League, Seasons, Managers and Players menu. The
 * route must also export `handle: FantasyShellHandle = { pageHeader: true }`,
 * or the old header shows above it.
 */
export function FantasyPageHeader({
  section,
  title,
  eyebrow,
  subtitle,
  titleStart,
  titleEnd,
  back,
  children,
}: FantasyPageHeaderProps) {
  const { isMember, latestSeason } = useFantasyLeague();
  const menu: { name: FantasySectionName; label: string; to: string }[] = [
    { name: "league", label: "League", to: fantasyPaths.league() },
    {
      name: "seasons",
      label: "Seasons",
      to: latestSeason ? fantasyPaths.season(latestSeason) : fantasyPaths.league(),
    },
    { name: "managers", label: "Managers", to: fantasyPaths.managers() },
    { name: "players", label: "Players", to: fantasyPaths.players() },
  ];

  const heading = (
    <h1 className="min-w-0 font-display text-[44px] leading-none [overflow-wrap:anywhere] wide:text-[60px]">{title}</h1>
  );

  return (
    <header className="bg-black text-white dark:bg-[#050505]">
      <div
        className={`${contentClass} flex flex-col gap-[18px] pt-5 wide:flex-row wide:items-end wide:justify-between wide:gap-10 wide:pt-8`}
      >
        <div className="flex min-w-0 flex-col gap-2 wide:pb-[26px]">
          {back ? (
            <Link
              to={back.to}
              className={`-mb-2.5 -mt-3.5 inline-flex min-h-[44px] items-center self-start font-mono text-[13px] font-semibold text-accent-bright underline underline-offset-[5px] wide:-mb-2 wide:-mt-5 ${focusClass}`}
            >
              ← {back.label}
            </Link>
          ) : null}
          {eyebrow ? (
            <p className="font-mono text-[11.5px] font-semibold uppercase leading-[1.35] tracking-[0.04em] text-accent-bright">
              {eyebrow}
            </p>
          ) : null}
          {titleStart || titleEnd ? (
            <div className="flex items-center gap-4">
              {titleStart}
              {heading}
              {titleEnd ? <span className="ml-auto shrink-0 wide:ml-0">{titleEnd}</span> : null}
            </div>
          ) : (
            heading
          )}
          {subtitle ? <p className="text-sm leading-[1.4] text-zinc-300">{subtitle}</p> : null}
        </div>
        <div className="-mx-[18px] flex border-t border-zinc-700 wide:mx-0 wide:shrink-0 wide:border-0">
          <nav aria-label="Fantasy football pages" className="flex min-w-0 flex-1">
            {menu.map((entry) => (
              <Link
                key={entry.name}
                to={entry.to}
                prefetch="intent"
                aria-current={entry.name === section ? "true" : undefined}
                className={`flex min-h-[46px] flex-auto items-center justify-center px-1 font-mono text-[12.5px] font-semibold no-underline wide:min-h-[50px] wide:px-5 wide:text-sm ${
                  entry.name === section ? "bg-accent text-[#0a0a0a]" : "text-zinc-200 hover:text-accent-bright"
                } ${focusClass}`}
              >
                {entry.label}
              </Link>
            ))}
          </nav>
          <FantasyMenu
            isMember={isMember}
            buttonClassName="h-[46px] w-11 hover:text-accent-bright wide:h-[50px]"
          />
        </div>
      </div>
      {children ? <div className={contentClass}>{children}</div> : null}
    </header>
  );
}

type FaceOffSide = {
  manager: CircleManager;
  /** Team name, on a matchup. */
  detail?: ReactNode;
  score: ReactNode;
  isWinner: boolean;
};

type HeaderFaceOffProps = {
  /** One side alone is a bye. */
  sides: readonly [FaceOffSide, FaceOffSide?];
  scope: CircleScope;
  /** "points" for one game's scores, "wins" for an all-time count. */
  scoreType: "points" | "wins";
};

/** Two managers and their scores. Goes inside FantasyPageHeader. */
export function HeaderFaceOff({ sides, scope, scoreType }: HeaderFaceOffProps) {
  const { fullName } = useFantasyLeague();
  const scoreClass =
    scoreType === "points"
      ? "font-mono text-[32px] font-semibold leading-[1.1] wide:text-[52px]"
      : "font-display text-[64px] leading-[0.9] wide:text-[88px]";

  return (
    <div className="flex gap-4 border-t border-zinc-700 pb-6 pt-5 wide:gap-[110px]">
      {sides.map((side, index) =>
        side ? (
          <div
            key={side.manager.id}
            className={`flex min-w-0 flex-1 flex-col gap-2 wide:items-center wide:gap-3.5 ${
              index === 0 ? "wide:flex-row" : "items-end text-right wide:flex-row-reverse"
            }`}
          >
            <ManagerCircle manager={side.manager} scope={scope} size="header" />
            <span className="min-w-0 max-w-full [overflow-wrap:anywhere]">
              <span className={`block font-semibold ${side.detail ? "" : "wide:text-xl"}`}>
                {fullName(side.manager.id)}
              </span>
              {side.detail ? (
                <span className="block text-[13px] leading-[1.3] text-zinc-300">{side.detail}</span>
              ) : null}
            </span>
            <span
              className={`${scoreClass} ${side.isWinner ? "text-accent-bright" : "text-white"} ${
                index === 0 ? "wide:ml-auto" : "wide:mr-auto"
              }`}
            >
              {side.score}
            </span>
          </div>
        ) : null
      )}
    </div>
  );
}

/** Everything under the header. Spaces its children evenly. */
export function FantasyPageMain({ children }: { children: ReactNode }) {
  return (
    <div className={`${contentClass} flex flex-col gap-[30px] pb-12 pt-[26px] text-[15px] leading-[1.4] wide:gap-8 wide:pt-8`}>
      {children}
    </div>
  );
}

type FantasySectionProps = {
  title: ReactNode;
  /** Small label across from the title, like "Week 17". */
  aside?: ReactNode;
  /** A sentence under the title saying what the numbers are. */
  note?: ReactNode;
  children: ReactNode;
};

/** A titled part of a page. */
export function FantasySection({ title, aside, note, children }: FantasySectionProps) {
  return (
    <section className="flex min-w-0 flex-col gap-3.5">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="font-display text-[30px] leading-[1.05]">{title}</h2>
        {aside ? <span className={`shrink-0 ${labelClass}`}>{aside}</span> : null}
      </div>
      {note ? <p className="text-[13px] leading-[1.4] text-ink-muted">{note}</p> : null}
      {children}
    </section>
  );
}

export type SummaryFact = {
  label: string;
  value: ReactNode;
  detail: ReactNode;
  /** Fills the box with the accent color. Use it on one fact. */
  highlight?: boolean;
};

type SummaryFactsProps = {
  facts: readonly [SummaryFact, SummaryFact, SummaryFact, SummaryFact];
  /** Stacks them from 1720px up, for the season page's left column. */
  stackOnWide?: boolean;
};

/** The block of four facts at the top of a page. */
export function SummaryFacts({ facts, stackOnWide }: SummaryFactsProps) {
  return (
    <dl
      className={`grid grid-cols-2 gap-[1.5px] overflow-hidden rounded-md border-[1.5px] border-line bg-line wide:grid-cols-4 ${
        stackOnWide ? "[@media(min-width:1720px)]:!grid-cols-1" : ""
      }`}
    >
      {facts.map((fact) => (
        <div
          key={fact.label}
          className={`flex min-w-0 flex-col gap-1 p-3 [overflow-wrap:anywhere] wide:p-4 ${
            fact.highlight ? "bg-accent text-[#19130d]" : "bg-surface text-ink"
          }`}
        >
          <dt className={`${labelClass} ${fact.highlight ? "!text-[#19130d]" : ""}`}>{fact.label}</dt>
          <dd className="font-display text-[25px] leading-[1.05] wide:text-[30px]">{fact.value}</dd>
          <dd className={`text-[13px] leading-[1.4] ${fact.highlight ? "" : "text-ink-muted"}`}>
            {fact.detail}
          </dd>
        </div>
      ))}
    </dl>
  );
}

type TextLinkProps = {
  to: string;
  children: ReactNode;
  /** For a link on an ink-colored background. */
  isInverted?: boolean;
};

/** Underlined mono link, like "Open manager page". */
export function TextLink({ to, children, isInverted }: TextLinkProps) {
  return (
    <Link
      to={to}
      className={`inline-flex min-h-[44px] items-center self-start font-mono text-[13px] font-semibold underline decoration-accent decoration-2 underline-offset-[5px] ${
        isInverted ? "text-paper hover:decoration-4" : "text-ink hover:text-accent-text"
      } ${focusClass}`}
    >
      {children}
    </Link>
  );
}

/** Rounded button for loading or showing more of a list. */
export function PillButton({
  children,
  fullWidth,
  ...button
}: Pick<ButtonHTMLAttributes<HTMLButtonElement>, "onClick" | "aria-expanded" | "aria-controls"> & {
  children: ReactNode;
  fullWidth?: boolean;
}) {
  return (
    <button
      type="button"
      {...button}
      className={`min-h-[44px] rounded-full border-[1.5px] border-line bg-surface px-3.5 font-mono text-[12.5px] font-semibold text-ink hover:text-accent-text ${
        fullWidth ? "w-full" : "self-start"
      } ${focusClass}`}
    >
      {children}
    </button>
  );
}

/** Tinted box for a plain message, like moves that were never saved. */
export function Note({ children }: { children: ReactNode }) {
  return (
    <p className="rounded bg-accent-soft px-3.5 py-3 text-sm leading-[1.45] text-accent-ink">{children}</p>
  );
}
