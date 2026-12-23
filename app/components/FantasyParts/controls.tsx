import { useSearchParams } from "@remix-run/react";
import { useEffect, useRef } from "react";
import { cardClass, focusClass } from "./styles";

type Option<T extends string> = { value: T; label: string };

type ChoiceProps<T extends string> = {
  /** Read out for the group, like "Sort managers by". */
  label: string;
  value: T;
  onChange: (value: T) => void;
};

/** For a row that scrolls sideways: a link can arrive with a choice that starts out of view. */
export function useScrollToChosen(value: string) {
  const rowRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const row = rowRef.current;
    const chosen = row?.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (!row || !chosen) return;
    const rowBox = row.getBoundingClientRect();
    const chosenBox = chosen.getBoundingClientRect();
    if (chosenBox.left < rowBox.left || chosenBox.right > rowBox.right) {
      row.scrollLeft += chosenBox.left - rowBox.left - 18;
    }
  }, [value]);
  return rowRef;
}

/** Pills in one row that scrolls sideways on a phone. Place it straight in the page, not in a card. */
export function SortChips<T extends string>({
  label,
  options,
  value,
  onChange,
}: ChoiceProps<T> & { options: readonly Option<T>[] }) {
  const rowRef = useScrollToChosen(value);

  return (
    <div
      ref={rowRef}
      role="group"
      aria-label={label}
      className="-mx-[18px] -my-1.5 flex gap-2 overflow-x-auto px-[18px] py-1.5 [scrollbar-width:none] wide:-mx-1.5 wide:px-1.5 [&::-webkit-scrollbar]:hidden"
    >
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={option.value === value}
          onClick={() => onChange(option.value)}
          className={`min-h-[44px] shrink-0 whitespace-nowrap rounded-full border-[1.5px] border-line px-3.5 font-mono text-[12.5px] font-semibold ${
            option.value === value ? "bg-ink text-paper" : "bg-surface text-ink hover:text-accent-text"
          } ${focusClass}`}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

/** Two halves of one box, for picking between two views of a page. */
export function TwoWaySwitch<T extends string>({
  label,
  options,
  value,
  onChange,
}: ChoiceProps<T> & { options: readonly [Option<T>, Option<T>] }) {
  return (
    <div role="group" aria-label={label} className={`${cardClass} flex wide:w-[340px]`}>
      {options.map((option, index) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={option.value === value}
          onClick={() => onChange(option.value)}
          className={`min-h-[48px] flex-1 px-2 text-center text-[15px] font-semibold ${
            index === 0 ? "rounded-l-[4px]" : "rounded-r-[4px] border-l-[1.5px] border-line"
          } ${option.value === value ? "bg-ink text-paper" : "bg-surface text-ink hover:text-accent-text"} ${focusClass}`}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

type StepControlProps = {
  /** What is being stepped through: "Week" or "Round". */
  unit: string;
  value: number;
  min?: number;
  max: number;
  onChange: (value: number) => void;
  /** Adds "of 17" after the number. */
  showMax?: boolean;
};

/** Back and forward arrows around "Week 10" or "Round 1 of 17". */
export function StepControl({ unit, value, min = 1, max, onChange, showMax }: StepControlProps) {
  // Not `disabled`: that would drop keyboard focus on reaching an end.
  const arrow = (step: -1 | 1) => {
    const isAtEnd = step === -1 ? value <= min : value >= max;
    return (
      <button
        type="button"
        aria-label={`${step === -1 ? "Previous" : "Next"} ${unit.toLowerCase()}`}
        aria-disabled={isAtEnd}
        onClick={() => (isAtEnd ? undefined : onChange(value + step))}
        className={`h-12 w-14 rounded-md text-center text-xl ${
          isAtEnd ? "cursor-default opacity-30" : "hover:text-accent-text"
        } ${focusClass}`}
      >
        <span aria-hidden="true">{step === -1 ? "←" : "→"}</span>
      </button>
    );
  };

  return (
    <div role="group" aria-label={unit} className={`${cardClass} flex items-center justify-between wide:w-[340px]`}>
      {arrow(-1)}
      <span aria-live="polite" className="font-mono text-base font-semibold">
        {unit} {value}
        {showMax ? ` of ${max}` : ""}
      </span>
      {arrow(1)}
    </div>
  );
}

/**
 * Keeps a chosen sort, tab or view in the URL, and ignores values that aren't
 * in `values`. The first value is the default and stays out of the URL.
 *
 *   const [sort, setSort] = useUrlChoice("sort", ["win-pct", "titles"]);
 *
 * Changing it reruns the page's loader unless the page exports
 * shouldRevalidate. Set one param per click: a second call in the same click
 * would undo the first.
 */
export function useUrlChoice<const T extends string>(
  param: string,
  values: readonly [T, ...T[]]
): [T, (value: T) => void] {
  const [searchParams, setSearchParams] = useSearchParams();
  const current = values.find((value) => value === searchParams.get(param)) ?? values[0];

  const choose = (value: T) =>
    setSearchParams(
      (params) => {
        const next = new URLSearchParams(params);
        if (value === values[0]) next.delete(param);
        else next.set(param, value);
        return next;
      },
      { replace: true, preventScrollReset: true }
    );

  return [current, choose];
}
