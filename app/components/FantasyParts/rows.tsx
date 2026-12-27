import { Link } from "@remix-run/react";
import type { ReactNode } from "react";
import { useCallback, useId, useState } from "react";
import { cardClass, focusClass, labelClass } from "./styles";

type RowTextProps = {
  /** Small capital line above the title, like "Highest scores". */
  label?: ReactNode;
  title: ReactNode;
  subtitle?: ReactNode;
  /** Accent line under the subtitle, like "Champion". */
  highlight?: ReactNode;
};

type RowStartProps = {
  /** Place in a ranked list. */
  rank?: number;
  /** A year or a price before the picture. */
  lead?: ReactNode;
  /** ManagerCircle, ManagerCircles or PlayerPhoto. */
  media?: ReactNode;
};

const RowStart = ({ rank, lead, media }: RowStartProps) => (
  <>
    {rank === undefined ? null : (
      <span className="w-[18px] shrink-0 font-mono text-[12.5px] font-semibold text-ink-muted">
        {rank}
      </span>
    )}
    {lead === undefined ? null : (
      <span className="w-[46px] shrink-0 font-mono text-[17px] font-semibold">{lead}</span>
    )}
    {media}
  </>
);

const RowText = ({
  label,
  title,
  subtitle,
  highlight,
  below,
}: RowTextProps & { below?: ReactNode }) => (
  <span className="flex min-w-0 flex-1 flex-col [overflow-wrap:anywhere]">
    {label ? <span className={labelClass}>{label}</span> : null}
    <span className="text-base font-semibold leading-tight">{title}</span>
    {subtitle ? <span className="text-[13px] leading-[1.4] text-ink-muted">{subtitle}</span> : null}
    {highlight ? (
      <span className="text-[13px] font-semibold leading-[1.4] text-accent-text">{highlight}</span>
    ) : null}
    {below}
  </span>
);

type ListRowProps = RowTextProps &
  RowStartProps & {
    /** Makes the whole row a link. */
    to?: string;
    badge?: ReactNode;
    value?: ReactNode;
    /** Small line under the value, like "32 starts". */
    valueNote?: ReactNode;
    /** Shows an arrow at the end of a linked row. */
    showArrow?: boolean;
  };

/** A plain row with a dashed line under it. Use PlayerRow for players. */
export function ListRow({
  to,
  rank,
  lead,
  media,
  badge,
  value,
  valueNote,
  showArrow,
  ...text
}: ListRowProps) {
  const content = (
    <>
      <RowStart rank={rank} lead={lead} media={media} />
      <RowText {...text} />
      {badge}
      {value === undefined ? null : (
        <span className="flex min-w-[54px] shrink-0 flex-col items-end gap-0.5 text-right">
          <span className="whitespace-nowrap font-mono text-[17px] font-semibold">{value}</span>
          {valueNote ? (
            <span className="text-[13px] leading-[1.4] text-ink-muted">{valueNote}</span>
          ) : null}
        </span>
      )}
      {to && showArrow ? <span aria-hidden="true">→</span> : null}
    </>
  );
  const className =
    "flex min-h-[60px] w-full items-center gap-[11px] border-b border-dashed border-zinc-400 py-2 dark:border-line-muted";

  if (!to) return <div className={className}>{content}</div>;
  return (
    <Link to={to} className={`${className} text-ink no-underline hover:text-accent-text ${focusClass}`}>
      {content}
    </Link>
  );
}

export type Stat = {
  label: string;
  value: ReactNode;
  /** Hidden from 900px up, for a stat the card's own row already shows there. */
  phoneOnly?: boolean;
};

export const Chevron = ({ isOpen }: { isOpen: boolean }) => (
  <svg
    aria-hidden="true"
    viewBox="0 0 14 14"
    className={`h-3.5 w-3.5 shrink-0 ${isOpen ? "rotate-180" : ""}`}
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
  >
    <path d="M2 5l5 5 5-5" />
  </svg>
);

type ExpandableCardProps = RowTextProps &
  RowStartProps & {
    isOpen: boolean;
    onToggle: () => void;
    /** Columns before the value, from 900px up. Repeat them inside for phones. */
    stats?: Omit<Stat, "phoneOnly">[];
    value?: ReactNode;
    /** Small extra under the text, like a bar. */
    below?: ReactNode;
    /** A shorter row, for a title-only card like "Scoring". */
    compact?: boolean;
    /** What opens. Links belong here, not in the row, which is a button. */
    children: ReactNode;
  };

/** A card whose row opens to show more. Pair it with useOpenCard. */
export function ExpandableCard({
  isOpen,
  onToggle,
  rank,
  lead,
  media,
  stats,
  value,
  below,
  compact,
  children,
  ...text
}: ExpandableCardProps) {
  const detailsId = useId();
  return (
    <article className={`${cardClass} [container-type:inline-size]`}>
      <button
        type="button"
        aria-expanded={isOpen}
        aria-controls={detailsId}
        onClick={onToggle}
        className={`flex ${compact ? "min-h-[54px]" : "min-h-[66px]"} w-full items-center gap-[11px] rounded-md px-3 py-2.5 text-left ${focusClass}`}
      >
        <RowStart rank={rank} lead={lead} media={media} />
        <RowText {...text} below={below} />
        {stats?.length ? (
          <span className="mr-2.5 hidden gap-[clamp(15px,2.4cqw,26px)] text-right wide:flex">
            {stats.map((stat) => (
              <span key={stat.label} className="flex flex-col gap-0.5 whitespace-nowrap">
                <span className={labelClass}>{stat.label}</span>
                <span className="font-mono font-semibold">{stat.value}</span>
              </span>
            ))}
          </span>
        ) : null}
        {value === undefined ? null : (
          <span
            className={`shrink-0 whitespace-nowrap text-right font-mono text-[19px] font-semibold wide:text-[21px] ${
              stats?.length ? "wide:min-w-[clamp(64px,8cqw,78px)]" : ""
            }`}
          >
            {value}
          </span>
        )}
        <Chevron isOpen={isOpen} />
      </button>
      <div id={detailsId} hidden={!isOpen}>
        {isOpen ? (
          <div className="mx-3 flex flex-col gap-3.5 border-t border-dashed border-zinc-400 pb-3 pt-3.5 dark:border-line-muted">
            {children}
          </div>
        ) : null}
      </div>
    </article>
  );
}

/**
 * One open card at a time in a list. Spread the result onto each card:
 *
 *   const openCard = useOpenCard(firstManagerId);
 *   <ExpandableCard {...openCard(manager.id)} title={...}>
 */
export function useOpenCard(initial: string | number | null = null) {
  const [openKey, setOpenKey] = useState(initial);
  return useCallback(
    (key: string | number) => ({
      isOpen: openKey === key,
      onToggle: () => setOpenKey((current) => (current === key ? null : key)),
    }),
    [openKey]
  );
}

/** Labeled numbers inside an open card, three to a row. */
export function StatGrid({ stats, columns = 3 }: { stats: Stat[]; columns?: 3 | 6 }) {
  if (!stats.length) return null;
  return (
    <dl
      className={`grid grid-cols-3 gap-x-2.5 gap-y-3.5 ${columns === 6 ? "wide:grid-cols-6" : ""} ${
        stats.every((stat) => stat.phoneOnly) ? "wide:hidden" : ""
      }`}
    >
      {stats.map((stat) => (
        <div
          key={stat.label}
          className={`flex min-w-0 flex-col gap-[3px] ${stat.phoneOnly ? "wide:hidden" : ""}`}
        >
          <dt className={labelClass}>{stat.label}</dt>
          <dd className="font-mono font-semibold [overflow-wrap:anywhere]">{stat.value}</dd>
        </div>
      ))}
    </dl>
  );
}

/** A big number with a small line under it, like "161.3 scored". Pass it as a row's or card's value. */
export function ValueWithNote({ value, note }: { value: ReactNode; note?: ReactNode }) {
  return (
    <span className="flex flex-col items-end">
      <span className="font-mono text-[20px] font-semibold leading-[1.3] wide:text-[22px]">{value}</span>
      {note ? <span className="font-body text-[13px] font-normal leading-[1.4] text-ink-muted">{note}</span> : null}
    </span>
  );
}

/** Label on the left, value on the right, for rules and totals. */
export function KeyValueList({ items }: { items: { label: ReactNode; value: ReactNode }[] }) {
  return (
    <dl>
      {items.map((item, index) => (
        <div
          key={index}
          className="flex justify-between gap-3.5 border-b border-dashed border-line-muted py-2 text-sm last:border-b-0"
        >
          <dt>{item.label}</dt>
          <dd className="text-right font-mono font-semibold">{item.value}</dd>
        </div>
      ))}
    </dl>
  );
}
