import { Link } from "@remix-run/react";
import type { CircleScope } from "~/utils/fantasy/manager-circle";
import { pointsVsAverage } from "~/utils/fantasy/league-home";
import { tradeText, startsText, type Trade, type TradeSide, type TradeSummary } from "~/utils/fantasy/moves";
import { fantasyPaths } from "~/utils/fantasy/paths";
import { keepWeeksWhole } from "~/utils/fantasy/week-ranges";
import { ManagerCircle } from "./managers";
import { PlayerName, PlayerPhoto, SeasonLine } from "./players";
import { ListRow } from "./rows";
import { focusClass } from "./styles";
import { useFantasyLeague } from "./use-fantasy-league";

type SideProps = {
  side: TradeSide;
  year: number;
  scope: CircleScope;
  logoPath: string | null;
  showsSender: boolean;
};

function Side({ side: { managerId, got, dropped }, year, scope, logoPath, showsSender }: SideProps) {
  const { shortName } = useFantasyLeague();
  const name = shortName(managerId);
  const sender = (fromId: number | null) =>
    showsSender && fromId !== null ? <span>From {shortName(fromId)}</span> : null;
  return (
    <div className="flex min-w-0 flex-1 flex-col gap-2.5 [overflow-wrap:anywhere]">
      <h3 className="flex items-center gap-2 font-semibold">
        <ManagerCircle manager={{ id: managerId, name, logoPath }} scope={scope} />
        <span className="min-w-0">{name} got</span>
      </h3>
      {got.map((item) =>
        item.kind === "money" ? (
          <p key={`money-${item.fromId}`} className="flex flex-col text-[13px] leading-[1.4] text-ink-muted">
            <span className="text-[15px] font-semibold text-ink">${item.amount} waiver money</span>
            {sender(item.fromId)}
          </p>
        ) : (
          <Link
            key={item.player.id}
            to={fantasyPaths.player(item.player.id, year)}
            className={`group flex min-w-0 flex-col gap-1.5 text-ink no-underline wide:flex-row ${focusClass}`}
          >
            <PlayerPhoto player={item.player} />
            <span className="flex min-w-0 flex-col text-[13px] leading-[1.4] text-ink-muted">
              <span className="text-[15px] font-semibold leading-[1.3] text-ink group-hover:text-accent-text">
                <PlayerName player={item.player} />
              </span>
              <span>
                <SeasonLine position={item.player.position} finish={item.finish} points={item.points} />
              </span>
              <span>{keepWeeksWhole(startsText(item.startsAfter, name))}</span>
              {sender(item.fromId)}
            </span>
          </Link>
        )
      )}
      {got.length ? null : <p className="text-[13px] text-ink-muted">Nothing</p>}
      {dropped.map((player) => (
        <p key={player} className="text-[13px] leading-[1.4] text-ink-muted">
          Dropped {player} in the same move
        </p>
      ))}
    </div>
  );
}

type TradeSidesProps = {
  trade: Trade;
  year: number;
  scope: CircleScope;
  /** The manager's team image that season. */
  logoPath?: (managerId: number) => string | null | undefined;
};

/** What each manager got in a trade, side by side. */
export function TradeSides({ trade, year, scope, logoPath }: TradeSidesProps) {
  const hasMoreTeams = trade.sides.length > 2;
  return (
    <div
      className={`flex ${
        hasMoreTeams
          ? "flex-col gap-3.5 [&>*+*]:border-t [&>*+*]:pt-3.5"
          : "gap-3.5 [&>*+*]:border-l [&>*+*]:pl-3.5"
      } [&>*+*]:border-zinc-400 dark:[&>*+*]:border-line-muted`}
    >
      {trade.sides.map((side) => (
        <Side
          key={side.managerId}
          side={side}
          year={year}
          scope={scope}
          logoPath={logoPath?.(side.managerId) ?? null}
          showsSender={hasMoreTeams}
        />
      ))}
    </div>
  );
}

/** One line a trade. Each opens that trade on the manager's page. */
export function TradeLines({ managerId, trades }: { managerId: number; trades: readonly TradeSummary[] }) {
  const { fullName, shortName } = useFantasyLeague();
  return (
    <div className="-mt-3">
      {trades.map((trade) => {
        const { label, title, got, gave } = tradeText(trade, shortName);
        return (
          <ListRow
            key={trade.id}
            to={fantasyPaths.managerTrades(managerId, trade.id)}
            media={<ManagerCircle manager={{ id: trade.withIds[0], name: fullName(trade.withIds[0]) }} scope="all-time" />}
            label={label}
            title={title}
            subtitle={
              <>
                <span className="block">{got}</span>
                <span className="block">{gave}</span>
              </>
            }
            value={trade.net === null ? undefined : pointsVsAverage(trade.net)}
          />
        );
      })}
    </div>
  );
}
