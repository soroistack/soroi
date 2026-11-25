import type { AppLimitAdvice } from "~/features/apps/limit-advice";
import type { AppSummary } from "~/features/apps/server/service";
import { Link } from "@tanstack/react-router";
import { ExternalLink, Gauge, Server } from "lucide-react";
import { motion } from "motion/react";
import {
  APP_STATUS_VIEW,
  appStateLabel,
  isDeploymentActive,
  liveUrls,
} from "~/features/apps/components/app-status";
import { DeployCommit } from "~/features/apps/components/DeployCommit";
import { DeploymentBadge } from "~/features/apps/components/DeploymentBadge";
import { UsageBars } from "~/features/apps/components/UsageBars";
import { timeAgo } from "~/features/databases/database-status";
import { GlassPanel } from "~/ui/GlassPanel";
import { listItem } from "~/ui/motion-presets";
import { StatusDot } from "~/ui/StatusDot";

// One app: where it runs, where it lives, what shipped last, and how hard it works.
export function AppCard({
  app,
  now,
  suggestion,
}: {
  app: AppSummary;
  now: Date;
  suggestion?: AppLimitAdvice;
}) {
  const deployment = app.lastDeployment;
  const deploying = deployment ? isDeploymentActive(deployment.status) : false;
  const urls = liveUrls(app.domains);

  return (
    <motion.li variants={listItem} className="list-none">
      <GlassPanel className="hover:border-line-strong relative flex h-full flex-col gap-4 p-4 transition-colors sm:p-5">
        <header className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 flex-col gap-1.5">
            <Link
              to="/apps/$appId"
              params={{ appId: app.id }}
              className="text-fg truncate text-base font-semibold after:absolute after:inset-0 after:rounded-[inherit]"
            >
              {app.name}
            </Link>
            <StatusDot
              status={deploying ? "starting" : APP_STATUS_VIEW[app.status].dot}
              label={appStateLabel(app)}
            />
          </div>
          {app.server ? (
            <Link
              to="/servers/$serverId"
              params={{ serverId: app.server.id }}
              className="border-line text-fg-muted hover:text-fg hover:border-line-strong rounded-chip relative z-10 inline-flex h-7 shrink-0 items-center gap-1.5 border px-2 text-xs"
            >
              <Server aria-hidden className="size-3.5" />
              {app.server.name}
            </Link>
          ) : (
            <span className="text-fg-subtle text-xs">No server</span>
          )}
        </header>

        {urls.length > 0 ? (
          <ul className="flex flex-col gap-1">
            {urls.slice(0, 2).map((entry) => (
              <li key={entry.domain}>
                <a
                  href={entry.url}
                  target="_blank"
                  rel="noreferrer"
                  className="text-fg hover:text-ion relative z-10 inline-flex max-w-full items-center gap-1.5 font-mono text-[0.8125rem]"
                >
                  <span className="truncate">{entry.domain}</span>
                  <ExternalLink aria-hidden className="size-3.5 shrink-0" />
                  {entry.active ? null : (
                    <span className="text-fg-subtle font-sans text-xs">
                      waiting for DNS
                    </span>
                  )}
                </a>
              </li>
            ))}
            {urls.length > 2 ? (
              <li className="text-fg-subtle text-xs">
                and {urls.length - 2} more
              </li>
            ) : null}
          </ul>
        ) : (
          <p className="text-fg-subtle text-[0.8125rem]">
            {app.server?.ipv4
              ? `No domain yet. Add one in the app's Domains tab.`
              : "No domain yet."}
          </p>
        )}

        <div className="border-line flex items-start justify-between gap-3 border-t pt-3">
          {deployment ? (
            <>
              <DeployCommit
                deployment={deployment}
                provider={app.gitProvider}
                repo={app.repo}
                meta={`#${deployment.number} · ${timeAgo(deployment.createdAt, now)}`}
              />
              <DeploymentBadge status={deployment.status} />
            </>
          ) : (
            <span className="text-fg-subtle text-sm">No deploys yet</span>
          )}
        </div>
        <UsageBars live={app.live} className="mt-auto" />
        {suggestion ? (
          <Link
            to="/apps/$appId"
            params={{ appId: app.id }}
            search={{ tab: "settings" }}
            title={suggestion.message}
            className={`relative z-10 -mt-2 inline-flex items-center gap-1.5 text-xs underline-offset-4 hover:underline ${
              suggestion.memory?.direction === "raise" ||
              suggestion.cpu?.direction === "raise"
                ? "text-flare"
                : "text-fg-subtle hover:text-fg-muted"
            }`}
          >
            <Gauge aria-hidden className="size-3.5 shrink-0" />
            {suggestion.short}
          </Link>
        ) : null}
      </GlassPanel>
    </motion.li>
  );
}
