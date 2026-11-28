import type { SuiteApp } from "~/features/catalog/apps";
import clsx from "clsx";
import { AppMark } from "~/ui/AppMark";

export function SwitcherRow({
  app,
  id,
  active,
  onPick,
  onHover,
}: {
  app: SuiteApp;
  id: string;
  active: boolean;
  onPick: () => void;
  onHover: () => void;
}) {
  return (
    <li
      id={id}
      role="option"
      aria-selected={active}
      onClick={onPick}
      onMouseMove={onHover}
      className={clsx(
        "rounded-control flex cursor-pointer items-center gap-3 px-2.5 py-2",
        active && "bg-raised",
        app.status === "soon" && "text-fg-subtle",
      )}
    >
      <AppMark
        app={app}
        className={clsx("size-7", app.status === "soon" && "opacity-70")}
      />
      <span className="min-w-0 flex-1 truncate">
        <span
          className={clsx("font-medium", app.status === "ready" && "text-fg")}
        >
          {app.name}
        </span>
        <span className="text-fg-subtle ml-2 text-sm">{app.job}</span>
      </span>
      {app.status === "soon" ? (
        <span className="text-fg-subtle text-xs">Coming soon</span>
      ) : (
        active && <span className="text-fg-subtle font-mono text-xs">↵</span>
      )}
    </li>
  );
}
