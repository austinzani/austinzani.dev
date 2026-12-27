import { useSearchParams } from "@remix-run/react";
import { useEffect, useId, useRef, useState } from "react";
import type { ReactNode } from "react";
import { Chevron } from "./rows";
import { cardClass, focusClass, labelClass } from "./styles";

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

/**
 * The row at the top of a page: tabs that pick what you're looking at, and one button
 * for settings that change how it reads. Leave either out. It stays one row however
 * many settings there are.
 *
 *   <ViewBar tabs={<ViewTabs ... />} filters={<FilterMenu settings={[...]} />} />
 */
export function ViewBar({ tabs, filters, note }: { tabs?: ReactNode; filters?: ReactNode; note?: ReactNode }) {
  return (
    <div className="flex flex-col gap-3">
      <div className="relative flex items-end justify-between gap-3 border-b-[1.5px] border-line wider:justify-end wider:border-b-0">
        {tabs}
        {filters}
      </div>
      {note ? <p className="text-[13px] leading-[1.4] text-ink-muted">{note}</p> : null}
    </div>
  );
}

/** Underlined tabs for the views of a page. Goes in a ViewBar. */
export function ViewTabs<T extends string>({
  label,
  options,
  value,
  onChange,
}: ChoiceProps<T> & { options: readonly Option<T>[] }) {
  return (
    <div role="group" aria-label={label} className="flex gap-5">
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={option.value === value}
          onClick={() => onChange(option.value)}
          className={`-mb-[1.5px] min-h-[48px] border-b-4 px-px text-[17px] font-semibold ${
            option.value === value ? "border-accent text-ink" : "border-transparent text-ink-muted hover:text-accent-text"
          } ${focusClass}`}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

export type FilterSetting<T extends string = string> = {
  label: string;
  /** The first is the default. */
  options: readonly (Option<T> & { description?: string })[];
  value: T;
  // Written as a method so settings with different values fit in one list.
  onChange(value: T): void;
};

/** What the button says: the choice itself for one setting, or how many are changed for more. */
export function filterButtonText(settings: readonly FilterSetting[]) {
  if (settings.length === 1) {
    const [{ options, value }] = settings;
    return options.find((option) => option.value === value)?.label ?? "Filters";
  }
  const changed = settings.filter(({ options, value }) => value !== options[0].value).length;
  return changed ? `Filters · ${changed}` : "Filters";
}

/** One button that opens a menu holding every setting. Goes in a ViewBar. */
export function FilterMenu({ settings }: { settings: readonly FilterSetting[] }) {
  const [isOpen, setIsOpen] = useState(false);
  const menuId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setIsOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setIsOpen(false);
      buttonRef.current?.focus();
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [isOpen]);

  const text = filterButtonText(settings);
  return (
    <div
      ref={rootRef}
      className="ml-auto"
      onBlur={(event) => {
        // Tabbing past the last choice closes it. A click on nothing has no next target.
        if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) setIsOpen(false);
      }}
    >
      <button
        ref={buttonRef}
        type="button"
        aria-expanded={isOpen}
        aria-controls={menuId}
        aria-label={settings.length === 1 ? `${settings[0].label}: ${text}` : undefined}
        onClick={() => setIsOpen((wasOpen) => !wasOpen)}
        className={`mb-[7px] flex min-h-[44px] items-center gap-2 whitespace-nowrap rounded-full border-[1.5px] border-line bg-surface px-3.5 font-mono text-[12.5px] font-semibold text-ink hover:text-accent-text ${focusClass}`}
      >
        {text}
        <Chevron isOpen={isOpen} />
      </button>
      <div
        id={menuId}
        hidden={!isOpen}
        className={`${cardClass} absolute right-0 top-[calc(100%+6px)] z-20 w-[min(320px,100%)] px-3.5 py-1 shadow-[0_8px_24px_rgba(0,0,0,0.18)]`}
      >
        {settings.map((setting) => (
          <div
            key={setting.label}
            role="group"
            aria-label={setting.label}
            className="border-t border-dashed border-zinc-400 first:border-t-0 dark:border-line-muted"
          >
            <span aria-hidden="true" className={`block pt-2.5 ${labelClass}`}>
              {setting.label}
            </span>
            {setting.options.map((option) => {
              const isChosen = option.value === setting.value;
              return (
                <button
                  key={option.value}
                  type="button"
                  aria-pressed={isChosen}
                  onClick={() => {
                    setting.onChange(option.value);
                    // With more settings it stays open, so several can change in one go.
                    if (settings.length > 1) return;
                    setIsOpen(false);
                    buttonRef.current?.focus();
                  }}
                  className={`flex min-h-[48px] w-full items-start gap-[11px] py-[11px] text-left hover:text-accent-text ${focusClass}`}
                >
                  <span
                    aria-hidden="true"
                    className="mt-px flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-full border-[1.5px] border-line bg-surface"
                  >
                    {isChosen ? <span className="h-2 w-2 rounded-full bg-ink" /> : null}
                  </span>
                  <span className="flex min-w-0 flex-col">
                    <span className="text-[15px] font-semibold leading-tight">{option.label}</span>
                    {option.description ? (
                      <span className="text-[13px] leading-[1.4] text-ink-muted">{option.description}</span>
                    ) : null}
                  </span>
                </button>
              );
            })}
          </div>
        ))}
      </div>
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
