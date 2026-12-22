import { Link } from "@remix-run/react";
import type { Database } from "../../../db_types";
import EmptyState from "~/components/EmptyState";
import { FantasySectionHeading } from "~/components/FantasyFootballUI";
import { focusClass } from "~/components/FantasyParts";
import { ScoreCardGroup } from "~/components/ScoreCard";
import { fantasyPaths } from "~/utils/fantasy/paths";

type SeasonWeekProps = {
  year: number;
  week: number;
  totalWeeks: number;
  isPlayoffs: boolean;
  matchups: Database["public"]["Views"]["game_detail"]["Row"][];
  highlightGame: string | null;
};

/**
 * The old week-by-week games, at /season/:year?view=week-by-week&week=N. Goes
 * away when the games page can take its links.
 */
export default function SeasonWeek({ year, week, totalWeeks, isPlayoffs, matchups, highlightGame }: SeasonWeekProps) {
  const games = matchups.filter((matchup) => !matchup.is_bye_week);
  const inWinnersBracket = (matchup: (typeof games)[number]) => Boolean(matchup.is_winners_bracket && matchup.is_playoffs);
  const groups = isPlayoffs
    ? [
        { title: "Winners bracket", matchups: games.filter(inWinnersBracket) },
        { title: "Other games", matchups: games.filter((matchup) => !inWinnersBracket(matchup)) },
      ]
    : [{ title: null, matchups }];

  return (
    <div className="flex min-w-0 flex-col gap-5">
      <nav aria-label="Weeks" className="-mx-[18px] flex gap-2 overflow-x-auto px-[18px] py-1.5 wide:mx-0 wide:flex-wrap wide:px-0">
        {Array.from({ length: totalWeeks }, (_, index) => index + 1).map((number) => (
          <Link
            key={number}
            to={fantasyPaths.seasonWeek(year, number)}
            replace
            preventScrollReset
            aria-current={number === week ? "page" : undefined}
            className={`inline-flex min-h-[44px] shrink-0 items-center rounded-full border-[1.5px] border-line px-3.5 font-mono text-[12.5px] font-semibold no-underline ${
              number === week ? "bg-ink text-paper" : "bg-surface text-ink hover:text-accent-text"
            } ${focusClass}`}
          >
            Week {number}
          </Link>
        ))}
      </nav>
      {matchups.length ? (
        groups.map((group) =>
          group.matchups.length ? (
            <div key={group.title}>
              {group.title ? <FantasySectionHeading>{group.title}</FantasySectionHeading> : null}
              <ScoreCardGroup matchups={group.matchups} highlightGame={highlightGame} />
            </div>
          ) : null
        )
      ) : (
        <EmptyState title="No games yet" message="There are no scores for this week." />
      )}
    </div>
  );
}
