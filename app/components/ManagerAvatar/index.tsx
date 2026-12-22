import { managerColor, managerInitial } from "~/utils/fantasy/manager-circle";

type ManagerAvatarProps = {
  id?: string | number | null;
  name: string | null | undefined;
  className?: string;
  /** Set when the name is already written beside it. */
  decorative?: boolean;
};

const ManagerAvatar = ({ id, name, className, decorative }: ManagerAvatarProps) => {
  const color = managerColor(id ?? name);

  return (
    <span
      {...(decorative
        ? { "aria-hidden": true }
        : { role: "img", "aria-label": name ? `${name} avatar` : "Manager avatar" })}
      className={`flex aspect-square shrink-0 items-center justify-center rounded-full font-mono font-bold ${className ?? "h-10 w-10 text-sm"}`}
      style={{ backgroundColor: color.background, color: color.foreground }}
    >
      {managerInitial(name)}
    </span>
  );
};

export default ManagerAvatar;
