import { Link } from "@remix-run/react";
import { formatTeamPoints } from "~/utils/fantasy/labels";
import { sidesByResult, type Game } from "~/utils/fantasy/games";
import { fantasyPaths } from "~/utils/fantasy/paths";
import { ManagerCircle } from "./managers";
import { cardClass, focusClass, labelClass } from "./styles";
import { useFantasyLeague } from "./use-fantasy-league";

/** One game with both scores, winner first. Opens the matchup page. */
export function GameCard({ game }: { game: Game }) {
  const { fullName } = useFantasyLeague();
  const sides = sidesByResult(game);
  const hasWinner = sides.some((side) => side.isWinner);
  return (
    <Link
      to={fantasyPaths.matchup(game.year, game.week, game.home.managerId)}
      prefetch="intent"
      className={`${cardClass} flex min-w-0 flex-col gap-[9px] p-3 no-underline hover:text-accent-text ${focusClass}`}
    >
      {game.stage === "third-place" ? <span className={labelClass}>Third place</span> : null}
      {sides.map((side) => (
        <span
          key={side.managerId}
          className={`flex items-center gap-2.5 ${hasWinner && !side.isWinner ? "text-ink-muted" : "font-semibold"}`}
        >
          <ManagerCircle
            manager={{ id: side.managerId, name: side.managerName, logoPath: side.logoPath }}
            scope="season"
          />
          <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">{fullName(side.managerId)}</span>
          <span className="shrink-0 font-mono text-[17px] font-semibold">
            {side.score === null ? (game.away ? "-" : "") : formatTeamPoints(side.score, game.year)}
          </span>
        </span>
      ))}
      {game.away ? null : (
        <span className="flex min-h-[36px] items-center pl-[46px] text-ink-muted">
          {game.stage === "consolation" ? "No opponent" : "Bye"}
        </span>
      )}
      {game.wonOnBench ? (
        <span className="text-[13px] leading-[1.4] text-ink-muted">Level game, settled on bench points</span>
      ) : null}
    </Link>
  );
}
