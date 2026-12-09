import { useSuspenseQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { ArrowRight } from "lucide-react";
import { useT } from "~/features/i18n/use-t";
import { useFormat } from "~/features/i18n/use-t";
import { toneLabel } from "~/features/vulnerabilities/vulnerabilities";
import { useTRPC } from "~/platform/trpc-client";
import { cn } from "~/ui/class-names";
import { GlassPanel } from "~/ui/GlassPanel";

// The critical patches of the last week. Each row opens its card on the vulnerabilities page.
export function RecentVulnerabilities() {
  const format = useFormat();
  const t = useT();
  const trpc = useTRPC();
  const { data } = useSuspenseQuery(trpc.vulnerabilities.recent.queryOptions());
  if (data.patches.length === 0) return null;

  return (
    <section
      aria-labelledby="recent-vulnerabilities-heading"
      className="flex flex-col gap-4"
    >
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h2
          id="recent-vulnerabilities-heading"
          className="font-display text-fg text-lg font-medium tracking-tight"
        >
          {t(
            "vulnerabilities.recentVulnerabilities.criticalVulnerabilitiesThisWeek",
          )}
        </h2>
        <Link
          to="/vulnerabilities"
          className="text-fg-muted hover:text-fg inline-flex items-center gap-1.5 text-sm"
        >
          {data.more > 0
            ? `${data.more} more`
            : t("vulnerabilities.recentVulnerabilities.allVulnerabilities")}
          <ArrowRight aria-hidden className="size-4" />
        </Link>
      </div>
      <GlassPanel className="overflow-hidden">
        <ul>
          {data.patches.map((patch) => (
            <li
              key={patch.id}
              className="border-line hover:bg-raised/60 relative grid gap-x-4 gap-y-1 border-b px-4 py-3 last:border-b-0 sm:grid-cols-[9rem_minmax(0,1fr)_auto] sm:items-center"
            >
              <span className="flex items-baseline justify-between gap-2 sm:flex-col sm:gap-0.5">
                <span className="text-fg text-sm font-medium">
                  {patch.watch}
                </span>
                <span
                  className={cn(
                    "text-xs",
                    patch.tone === "critical" ? "text-flare" : "text-danger",
                  )}
                >
                  {toneLabel(patch.tone)}
                </span>
              </span>
              <Link
                to="/vulnerabilities"
                search={{ patch: patch.id }}
                className="text-fg min-w-0 text-sm after:absolute after:inset-0"
              >
                {patch.title}
                <span className="text-fg-muted mt-0.5 block text-xs">
                  {patch.fix
                    ? t("vulnerabilities.fixedIn", { version: patch.fix })
                    : t(
                        "vulnerabilities.recentVulnerabilities.noFixedVersionYet",
                      )}
                </span>
              </Link>
              {patch.publishedAt ? (
                <span className="text-fg-subtle font-mono text-xs tabular-nums">
                  {format.date(patch.publishedAt)}
                </span>
              ) : null}
            </li>
          ))}
        </ul>
      </GlassPanel>
    </section>
  );
}
