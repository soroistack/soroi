import type { StackOverview } from "~/features/apps/server/stack-overview";
import { Link } from "@tanstack/react-router";
import { Database } from "lucide-react";
import { SETUP_STATUS_LABELS, setupDotStatus } from "~/features/home/home";
import { useT } from "~/features/i18n/use-t";
import { StatusDot } from "~/ui/StatusDot";

type StackDatabase = StackOverview["databases"][number];

export function StackDatabaseCard({ database }: { database: StackDatabase }) {
  const t = useT();
  return (
    <article className="glass rounded-panel relative flex items-start justify-between gap-3 self-start p-5 max-sm:p-4">
      <div className="flex min-w-0 items-start gap-3">
        <Database aria-hidden className="text-flare mt-1 size-4 shrink-0" />
        <div className="flex min-w-0 flex-col gap-1">
          <h3 className="font-display text-fg truncate text-lg font-medium tracking-tight">
            <Link
              to="/databases"
              className="hover:text-ion rounded-panel transition-colors after:absolute after:inset-0"
            >
              {database.name}
            </Link>
          </h3>
          <p className="text-fg-subtle font-mono text-xs">
            {t("home.stackDatabaseCard.postgres", {
              version: database.version,
              location: database.location,
            })}
          </p>
        </div>
      </div>
      <StatusDot
        status={setupDotStatus("databases", database.status)}
        label={
          SETUP_STATUS_LABELS[database.status]
            ? t(
                SETUP_STATUS_LABELS[database.status] ??
                  "home.setupStatus.active",
              )
            : undefined
        }
        className="shrink-0"
      />
    </article>
  );
}
