import type { SuiteApp } from "~/features/catalog/apps";
import clsx from "clsx";

export function AppMark({
  app,
  className,
}: {
  app: SuiteApp;
  className?: string;
}) {
  if ("logo" in app) {
    return (
      <img
        src={app.logo}
        alt=""
        className={clsx(
          "rounded-control shrink-0",
          app.status === "soon" && "opacity-60 grayscale",
          className,
        )}
      />
    );
  }
  const Icon = app.icon;
  return (
    <span
      className={clsx(
        "rounded-control border-line bg-raised text-fg-subtle grid shrink-0 place-items-center border",
        className,
      )}
    >
      <Icon className="size-1/2" strokeWidth={1.75} />
    </span>
  );
}
