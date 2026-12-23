import { listText } from "~/utils/fantasy/labels";
import { themOrHim } from "~/utils/fantasy/player-page";
import { weekRanges } from "~/utils/fantasy/week-ranges";
import { useFantasyLeague } from "./use-fantasy-league";

type PossibleStartsNoteProps = {
  starts: readonly { year: number; week: number; managerId: number }[];
  position: string;
};

/** Says which starts one season's totals may be missing. */
export function PossibleStartsNote({ starts, position }: PossibleStartsNoteProps) {
  const { shortName } = useFantasyLeague();
  if (!starts.length) return null;
  const managerIds = [...new Set(starts.map((start) => start.managerId))];
  const list = listText(
    managerIds.map((id) => {
      const weeks = starts.filter((start) => start.managerId === id).map((start) => start.week);
      return `for ${shortName(id)} in ${weekRanges(weeks)}`;
    })
  );
  return (
    <p className="pt-2 text-[13px] leading-[1.4] text-ink-muted">
      {position === "DST" ? "They" : "He"} may also have started {list}. We can't tell {themOrHim(position)} from other
      players, so nobody gets those points.
    </p>
  );
}
