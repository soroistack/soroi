import type { DokkrApp } from "~/features/dokkr-host/components/use-dokkr-app";
import { Link } from "@tanstack/react-router";
import { ExternalLink, Server } from "lucide-react";
import { motion } from "motion/react";
import { DeploymentBadge } from "~/features/apps/components/DeploymentBadge";
import { timeAgo } from "~/features/databases/database-status";
import { formatBytes } from "~/features/servers/format-metrics";
import { GlassPanel } from "~/ui/GlassPanel";
import { listItem } from "~/ui/motion-presets";
import { StatusDot } from "~/ui/StatusDot";

// Dokkr itself in the app list, laid out like an app card. It deploys from GitHub Actions,
// so it has no app page.
export function DokkrAppCard({ dokkr, now }: { dokkr: DokkrApp; now: Date }) {
  const last = dokkr.deploys.at(-1);
  return (
    <motion.li variants={listItem} className="list-none">
      <GlassPanel className="relative flex h-full flex-col gap-4 p-4 sm:p-5">
        <header className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 flex-col gap-1.5">
            <span className="text-fg truncate text-base font-semibold">
              Soroi Deploy
            </span>
            <StatusDot status="running" label="Running" />
          </div>
          {dokkr.serverId ? (
            <Link
              to="/servers/$serverId"
              params={{ serverId: dokkr.serverId }}
              className="border-line text-fg-muted hover:text-fg hover:border-line-strong rounded-chip inline-flex h-7 shrink-0 items-center gap-1.5 border px-2 text-xs"
            >
              <Server aria-hidden className="size-3.5" />
              {dokkr.serverName ?? "Server"}
            </Link>
          ) : null}
        </header>

        <a
          href={`https://${dokkr.domain}`}
          className="text-fg hover:text-ion inline-flex max-w-full items-center gap-1.5 font-mono text-sm"
        >
          <span className="truncate">{dokkr.domain}</span>
          <ExternalLink aria-hidden className="size-3.5 shrink-0" />
        </a>

        <div className="border-line flex items-start justify-between gap-3 border-t pt-3">
          {last ? (
            <>
              <div className="flex min-w-0 flex-col gap-0.5">
                <span className="text-fg font-mono text-sm">{last.commit}</span>
                <span className="text-fg-subtle text-xs">
                  {timeAgo(last.at, now)} · from GitHub Actions
                </span>
              </div>
              <DeploymentBadge status="live" />
            </>
          ) : (
            <span className="text-fg-subtle text-sm">Development build</span>
          )}
        </div>
        <p className="text-fg-subtle mt-auto font-mono text-xs">
          Memory {formatBytes(dokkr.memoryBytes)}
        </p>
      </GlassPanel>
    </motion.li>
  );
}
