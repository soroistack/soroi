import type { CSSProperties } from "react";
import type { SuiteApp } from "~/features/catalog/apps";
import { appUrl, desktopApps, desktopSystems } from "@soroi/suite";
import clsx from "clsx";
import { ArrowRight } from "lucide-react";
import { SOROI_DOMAIN } from "~/features/brand/brand";
import { AppMark } from "~/ui/AppMark";

export function AppCard({
  app,
  className,
}: {
  app: SuiteApp;
  className?: string;
}) {
  const ready = app.status === "ready";
  const desktop = ready && "logo" in app && app.id in desktopApps;
  return (
    <article
      id={`app-${app.id}`}
      style={ready ? ({ "--app": app.accent } as CSSProperties) : undefined}
      className={clsx(
        "rounded-panel relative flex scroll-mt-24 flex-col gap-4 border",
        ready
          ? "border-line bg-surface shadow-highlight hover:border-app/50 p-5 transition-colors"
          : "border-line border-dashed p-4 sm:p-5",
        className,
      )}
    >
      <div className="flex items-center gap-3">
        <AppMark app={app} className={ready ? "size-10" : "size-9"} />
        <div className="min-w-0 flex-1">
          <h3 className={clsx("font-medium", !ready && "text-fg-muted")}>
            {ready ? (
              <a
                href={appUrl(app.id, SOROI_DOMAIN)}
                className="after:absolute after:inset-0"
              >
                {app.name}
              </a>
            ) : (
              app.name
            )}
          </h3>
          <p className="text-fg-subtle text-sm">{app.job}</p>
        </div>
        {ready && (
          <span className="text-fg-muted flex items-center gap-1.5 text-xs">
            <span className="bg-app size-1.5 rounded-full" />
            Ready
          </span>
        )}
      </div>
      <p
        className={clsx(
          "text-sm leading-6",
          ready ? "text-fg-muted" : "text-fg-subtle hidden sm:block",
        )}
      >
        {app.summary}
      </p>
      {desktop && (
        <a
          href={appUrl(app.id, SOROI_DOMAIN, "/?about=1#download")}
          className="text-fg-muted hover:text-fg relative mt-auto flex items-center gap-1.5 self-start text-sm"
        >
          Also on {desktopSystems(app.id)}
          <ArrowRight className="size-4" />
        </a>
      )}
    </article>
  );
}
