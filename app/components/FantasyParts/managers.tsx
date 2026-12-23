import ManagerAvatar from "~/components/ManagerAvatar";
import { managerCircle, managerCircles } from "~/utils/fantasy/manager-circle";
import type { CircleManager, CircleScope } from "~/utils/fantasy/manager-circle";
import { FantasyImage } from "./image";

const sizes = {
  regular: "h-9 w-9 text-[13px]",
  /** The two sides at the top of a matchup or head-to-head. */
  header: "h-11 w-11 text-base wide:h-[60px] wide:w-[60px] wide:text-[22px]",
};

type ManagerCircleProps = {
  /** Null draws a gray question mark, for when nobody is known. */
  manager: CircleManager | null;
  scope: CircleScope;
  size?: keyof typeof sizes;
};

/**
 * A manager's team image or colored initial. Always decorative, so write the
 * manager's name beside it.
 */
export function ManagerCircle({ manager, scope, size = "regular" }: ManagerCircleProps) {
  const circle = managerCircle(manager, scope);

  if (circle.kind === "unknown" || !manager) {
    return (
      <span
        aria-hidden="true"
        className={`flex shrink-0 items-center justify-center rounded-full bg-zinc-200 font-mono font-semibold text-zinc-600 ${sizes[size]}`}
      >
        ?
      </span>
    );
  }

  const initial = (
    <ManagerAvatar id={manager.id} name={manager.name} className={sizes[size]} decorative />
  );
  if (circle.kind === "initial") return initial;
  return (
    <FantasyImage
      path={circle.imagePath}
      alt=""
      className={`shrink-0 rounded-full border border-zinc-400 bg-white object-cover ${sizes[size]}`}
      fallback={initial}
    />
  );
}

/**
 * Overlapping circles for managers who shared a player. Draws three at most,
 * so say the real count in text beside it ("4 managers").
 */
export function ManagerCircles({
  managers,
  scope,
}: {
  managers: readonly CircleManager[];
  scope: CircleScope;
}) {
  if (!managers.length) return <ManagerCircle manager={null} scope={scope} />;
  return (
    <span aria-hidden="true" className="flex shrink-0">
      {managerCircles(managers).map((manager) => (
        <span
          key={manager.id}
          className="rounded-full ring-2 ring-surface [&:not(:first-child)]:-ml-5 wide:[&:not(:first-child)]:-ml-3.5"
        >
          <ManagerCircle manager={manager} scope={scope} />
        </span>
      ))}
    </span>
  );
}
