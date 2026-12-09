import { useSuspenseQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { ArrowRight } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { formatDuration } from "~/features/apps/components/app-status";
import { DeployCommit } from "~/features/apps/components/DeployCommit";
import { DeploymentBadge } from "~/features/apps/components/DeploymentBadge";
import { useNow } from "~/features/databases/components/use-now";
import { useT } from "~/features/i18n/use-t";
import { useTRPC } from "~/platform/trpc-client";
import { GlassPanel } from "~/ui/GlassPanel";
import { listItem } from "~/ui/motion-presets";
import { useFormat } from "~/features/i18n/use-t";

// The last deploys across all apps. The Home stack stream keeps their status live.
export function RecentDeploys() {
  const format = useFormat();
  const t = useT();
  const trpc = useTRPC();
  const now = useNow();
  const { data: stack } = useSuspenseQuery(trpc.apps.stack.queryOptions());
  const deploys = stack.recentDeployments;
  const apps = stack.apps;
  if (deploys.length === 0) return null;

  return (
    <section
      aria-labelledby="recent-deploys-heading"
      className="flex flex-col gap-4"
    >
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h2
          id="recent-deploys-heading"
          className="font-display text-fg text-lg font-medium tracking-tight"
        >
          {t("home.recentDeploys.recentDeploys")}
        </h2>
        <Link
          to="/apps"
          className="text-fg-muted hover:text-fg inline-flex items-center gap-1.5 text-sm"
        >
          {t("home.recentDeploys.allApps")}
          <ArrowRight aria-hidden className="size-4" />
        </Link>
      </div>
      <GlassPanel className="overflow-hidden">
        <ol>
          <AnimatePresence initial={false}>
            {deploys.map((deploy) => {
              const app = apps.find((entry) => entry.id === deploy.appId);
              return (
                <motion.li
                  key={deploy.id}
                  layout
                  variants={listItem}
                  initial="hidden"
                  animate="visible"
                  exit="exit"
                  className="border-line relative grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 border-b px-4 py-3 last:border-b-0 sm:grid-cols-[9rem_minmax(0,1fr)_6.5rem_6rem]"
                >
                  <Link
                    to="/apps/$appId"
                    params={{ appId: deploy.appId }}
                    search={{ deployment: deploy.id }}
                    className="text-fg truncate text-sm font-medium after:absolute after:inset-0"
                  >
                    {deploy.appName}
                    <span className="text-fg-subtle ml-2 font-mono text-xs">
                      #{deploy.number}
                    </span>
                  </Link>
                  <DeployCommit
                    deployment={deploy}
                    provider={app?.gitProvider ?? null}
                    repo={app?.repo ?? null}
                    meta={format.ago(deploy.createdAt, now)}
                    className="max-sm:col-span-2 max-sm:row-start-2"
                  />
                  <span className="text-fg-subtle hidden text-right font-mono text-xs tabular-nums sm:inline">
                    {formatDuration(deploy.durationMs)}
                  </span>
                  <span className="flex justify-end">
                    <DeploymentBadge status={deploy.status} />
                  </span>
                </motion.li>
              );
            })}
          </AnimatePresence>
        </ol>
      </GlassPanel>
    </section>
  );
}
