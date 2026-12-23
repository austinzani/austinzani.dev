import type { ReactNode } from "react";
import { finishLabel, formatPoints } from "~/utils/fantasy/labels";
import { nflLogoPath, nflTeamName } from "~/utils/fantasy/nfl-teams";
import { FantasyImage } from "./image";
import { ListRow } from "./rows";

export type FantasyPlayer = {
  name: string;
  /** As stored: QB, RB, WR, TE, K or DST. */
  position: string;
  headshotPath: string | null;
  /** From the query's nfl_team, or nflTeamToShow. Never guess one. */
  nflTeam: string | null;
};

const photoSizes = {
  regular: "h-11 w-11",
  /** Matchup lineups on a desktop. */
  lineup: "h-11 w-11 wide:h-[54px] wide:w-[54px]",
  /** Draft cards. */
  card: "h-16 w-16 wide:h-[72px] wide:w-[72px]",
  /** The top of the pop-up. */
  popUp: "h-[68px] w-[68px]",
  /** The top of a player's own page. */
  hero: "h-[76px] w-[76px] wide:h-24 wide:w-24",
};

// Some logos are near black, so they need an edge on a dark background.
const edgeOnBlack = "[filter:drop-shadow(0_0_1px_rgba(255,255,255,0.9))]";
const edgeInDarkTheme = "dark:[filter:drop-shadow(0_0_1px_rgba(255,255,255,0.9))]";

const Silhouette = ({ className }: { className: string }) => (
  <span aria-hidden="true" className={className}>
    <svg viewBox="0 0 72 72" className="h-full w-full" fill="#a1a1aa">
      <ellipse cx="36" cy="25" rx="12" ry="13" />
      <ellipse cx="36" cy="71" rx="26" ry="29" />
    </svg>
  </span>
);

/** Headshot, silhouette when there is none, or the team logo for a defense. */
export function PlayerPhoto({
  player,
  size = "regular",
}: {
  player: Pick<FantasyPlayer, "position" | "headshotPath">;
  size?: keyof typeof photoSizes;
}) {
  const circle = `block shrink-0 overflow-hidden rounded-full bg-[#e9e9ec] ${photoSizes[size]}`;
  return (
    <FantasyImage
      path={player.headshotPath}
      alt=""
      className={
        player.position === "DST"
          ? `shrink-0 object-contain ${edgeInDarkTheme} ${photoSizes[size]}`
          : `${circle} object-cover object-top`
      }
      fallback={<Silhouette className={circle} />}
    />
  );
}

/** A team's logo. Draws nothing when the team is unknown. */
export function NflLogo({
  team,
  onBlack = false,
  size = "regular",
}: {
  team: string | null;
  onBlack?: boolean;
  size?: "regular" | "hero";
}) {
  return (
    <FantasyImage
      path={nflLogoPath(team)}
      alt={nflTeamName(team) ?? ""}
      className={`inline-block ${size === "hero" ? "h-[34px] w-[34px]" : "h-[22px] w-[22px]"} shrink-0 object-contain align-middle ${onBlack ? edgeOnBlack : edgeInDarkTheme}`}
      fallback={null}
    />
  );
}

/** Name with the NFL logo after it. A defense's photo is already its logo. */
export function PlayerName({ player }: { player: Pick<FantasyPlayer, "name" | "position" | "nflTeam"> }) {
  if (player.position === "DST" || !nflLogoPath(player.nflTeam)) return <>{player.name}</>;

  // Keeps the logo beside the last part of the name, which can still break if the space is narrower.
  const split = player.name.lastIndexOf(" ") + 1;
  return (
    <>
      {player.name.slice(0, split)}
      <span className="inline-block max-w-full [overflow-wrap:anywhere]">
        {player.name.slice(split)}
        <span className="ml-1.5 inline-block align-middle leading-none">
          <NflLogo team={player.nflTeam} />
        </span>
      </span>
    </>
  );
}

/** Black "WR4" tag. */
export function FinishBadge({ position, finish }: { position: string; finish: number | null }) {
  return (
    <span className="inline-block shrink-0 whitespace-nowrap rounded-[3px] bg-ink px-1.5 font-mono text-xs font-semibold leading-[1.5] text-paper">
      {finishLabel(position, finish)}
    </span>
  );
}

/** "QB11, 281.8 in 2025", or that the player has no stats that season. Leave the year out on a page about one season. */
export function SeasonLine({
  position,
  finish,
  points,
  year,
}: {
  position: string;
  finish: number | null;
  points: number | null;
  year?: number;
}) {
  const when = year === undefined ? "" : ` in ${year}`;
  if (points === null) return <>No stats{when}</>;
  return (
    <>
      <span className="font-mono font-semibold">{finishLabel(position, finish)}</span>, {formatPoints(points)}{when}
    </>
  );
}

type PlayerRowProps = {
  player: FantasyPlayer;
  /** From fantasyPaths.player(id, season). */
  to: string;
  points: number;
  /** Small line under the points, like "32 starts". */
  pointsNote?: ReactNode;
  /** Shows the black finish badge. Null means the player has no finish. */
  finish?: number | null;
  /** Small lines under the name, like "QB2 in 2024" or "364.6 as a starter". */
  detail?: ReactNode;
  /** Place in a ranked list. */
  rank?: number;
  /** Anything else before the photo, like a waiver bid. */
  lead?: ReactNode;
};

/** One player in a list: photo, name, NFL logo, finish and points. */
export function PlayerRow({
  player,
  to,
  points,
  pointsNote,
  finish,
  detail,
  rank,
  lead,
}: PlayerRowProps) {
  return (
    <ListRow
      to={to}
      rank={rank}
      lead={lead}
      media={<PlayerPhoto player={player} />}
      title={<PlayerName player={player} />}
      subtitle={detail}
      badge={
        finish === undefined ? undefined : (
          <FinishBadge position={player.position} finish={finish} />
        )
      }
      value={formatPoints(points)}
      valueNote={pointsNote}
    />
  );
}
