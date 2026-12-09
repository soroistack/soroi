import type { StackOverview } from "~/features/apps/server/stack-overview";
import { Plus, Server } from "lucide-react";
import { serverFitHint } from "~/features/apps/components/app-status";
import { NEW_SERVER } from "~/features/apps/components/new-app-form";
import { formatCents } from "~/features/billing/format-money";
import { useT } from "~/features/i18n/use-t";
import { OptionTile } from "~/features/servers/components/OptionTile";
import { useFormat } from "~/features/i18n/use-t";

interface ServerChoiceProps {
  stack: StackOverview;
  value: string;
  onChange: (value: string) => void;
  // Monthly price of a new small server here. Null when prices are unavailable.
  newServerCents: number | null;
  newServerDisabled?: string;
}

// The person's app servers with room hints, then a new small server.
export function ServerChoice({
  stack,
  value,
  onChange,
  newServerCents,
  newServerDisabled,
}: ServerChoiceProps) {
  const format = useFormat();
  const t = useT();
  const appServers = stack.servers.filter(
    (server) => server.appServer && server.appServer.status !== "failed",
  );
  return (
    <div
      role="radiogroup"
      aria-label={t("apps.serverChoice.server")}
      className="grid gap-2 sm:grid-cols-2"
    >
      {appServers.map((server) => {
        const count = stack.apps.filter(
          (app) => app.server?.id === server.id,
        ).length;
        return (
          <OptionTile
            key={server.id}
            selected={value === server.id}
            onSelect={() => onChange(server.id)}
          >
            <span className="text-fg flex items-center gap-2 text-sm font-medium">
              <Server aria-hidden className="text-fg-subtle size-4" />
              {server.name}
              <span className="text-fg-subtle font-mono text-xs uppercase">
                {server.serverType.name}
              </span>
            </span>
            <span className="text-fg-muted text-[0.8125rem]">
              {server.appServer?.status === "provisioning"
                ? t("apps.serverChoice.stillSettingUpThe")
                : t("apps.serverChoice.fits", {
                    hint: serverFitHint(t, {
                      appCount: count,
                      memoryPercent: server.appServer?.memoryPercent ?? null,
                    }),
                  })}
            </span>
          </OptionTile>
        );
      })}
      <OptionTile
        selected={value === NEW_SERVER}
        disabled={Boolean(newServerDisabled) || newServerCents === null}
        disabledReason={
          newServerDisabled ?? t("apps.serverChoice.pricesAreUnavailableRight")
        }
        onSelect={() => onChange(NEW_SERVER)}
      >
        <span className="text-fg flex items-center gap-2 text-sm font-medium">
          <Plus aria-hidden className="text-fg-subtle size-4" />
          {t("apps.serverChoice.newSmallServer")}
          {newServerCents !== null ? (
            <span className="text-fg-muted font-mono text-xs">
              {t("apps.serverChoice.mo", {
                cents: format.money(newServerCents),
              })}
            </span>
          ) : null}
        </span>
        <span className="text-fg-muted text-[0.8125rem]">
          {newServerDisabled ??
            "4 GB, room for several small apps. One plan, one price."}
        </span>
      </OptionTile>
    </div>
  );
}
