import type { DatabaseTab } from "~/features/databases/database-tabs";
import { useState } from "react";
import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useSubscription } from "@trpc/tanstack-react-query";
import { ArrowLeft } from "lucide-react";
import { BackupsPanel } from "~/features/databases/components/BackupsPanel";
import { ConnectPanel } from "~/features/databases/components/ConnectPanel";
import { DatabasePowerMenu } from "~/features/databases/components/DatabasePowerMenu";
import { OneTimeCredentials } from "~/features/databases/components/OneTimeCredentials";
import { OverviewPanel } from "~/features/databases/components/OverviewPanel";
import { SettingsPanel } from "~/features/databases/components/SettingsPanel";
import { SetupProgress } from "~/features/databases/components/SetupProgress";
import { SwitchOverCard } from "~/features/databases/components/SwitchOverCard";
import { useCredentialReveal } from "~/features/databases/components/use-credential-reveal";
import { useNow } from "~/features/databases/components/use-now";
import {
  databaseKindLabel,
  databaseStatusView,
} from "~/features/databases/database-status";
import { useT } from "~/features/i18n/use-t";
import { useFormat } from "~/features/i18n/use-t";
import { findLocation } from "~/features/locations/locations";
import { useTRPC } from "~/platform/trpc-client";
import { Alert } from "~/ui/Alert";
import { PageHeader } from "~/ui/PageHeader";
import { StatusDot } from "~/ui/StatusDot";
import { Tabs } from "~/ui/Tabs";

interface DatabaseDetailProps {
  databaseId: string;
  planId: string | null;
  tab: DatabaseTab;
  onPlanChange: (planId: string | null) => void;
  onTabChange: (tab: DatabaseTab) => void;
}

export function DatabaseDetail({
  databaseId,
  planId,
  tab,
  onPlanChange,
  onTabChange,
}: DatabaseDetailProps) {
  const format = useFormat();
  const t = useT();
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const { data: database } = useSuspenseQuery(
    trpc.databases.get.queryOptions({ id: databaseId }),
  );
  const credentials = useCredentialReveal(databaseId);
  const now = useNow();
  const [connectionHistory, setConnectionHistory] = useState<
    { t: number; v: number }[]
  >([]);
  const live = useSubscription(
    trpc.databases.liveMetrics.subscriptionOptions(
      { id: databaseId },
      {
        onData: (event) => {
          // The agent moves the status on its own, e.g. from "Starting up" to "Running".
          const shown = queryClient.getQueryData(
            trpc.databases.get.queryKey({ id: databaseId }),
          )?.status;
          if (event.data.status !== shown) {
            void queryClient.invalidateQueries({
              queryKey: trpc.databases.pathKey(),
            });
          }
          const metrics = event.data.metrics;
          if (!metrics) return;
          const t = Date.parse(metrics.collectedAt);
          setConnectionHistory((previous) =>
            previous.at(-1)?.t === t
              ? previous
              : [...previous, { t, v: metrics.postgres.connections }].slice(
                  -40,
                ),
          );
        },
      },
    ),
  );

  const view = databaseStatusView(database.status);
  const city = findLocation(database.location)?.city ?? database.location;
  const needsAttention =
    database.status === "degraded" || database.status === "failed";

  return (
    <div className="flex flex-col gap-6">
      <Link
        to="/databases"
        className="text-fg-muted hover:text-fg inline-flex items-center gap-1.5 self-start text-sm"
      >
        <ArrowLeft aria-hidden className="size-4" />
        {t("databases.databaseDetail.databases")}
      </Link>
      <PageHeader
        title={database.name}
        description={
          <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <StatusDot status={view.dot} label={t(view.labelKey)} />
            <span>
              {databaseKindLabel(t, database.version, database.serverType)}
            </span>
            <span>{city}</span>
            <span className="text-fg-subtle">
              {database.lastBackupAt
                ? t("databases.databaseDetail.lastBackup", {
                    ago: format.ago(database.lastBackupAt, now),
                  })
                : t("databases.databaseDetail.noBackupYet")}
            </span>
          </span>
        }
        meta={
          database.monthlyCents === null
            ? undefined
            : t("databases.databaseDetail.perMonth", {
                price: format.money(database.monthlyCents),
              })
        }
        actions={
          <DatabasePowerMenu database={database} onPlanStarted={onPlanChange} />
        }
      />
      {needsAttention && database.statusMessage ? (
        <Alert tone="danger">{database.statusMessage}</Alert>
      ) : null}
      <SetupProgress
        database={database}
        planId={planId}
        onDone={() => onPlanChange(null)}
      />
      <OneTimeCredentials database={database} credentials={credentials} />
      <SwitchOverCard database={database} />
      <Tabs
        value={tab}
        onValueChange={onTabChange}
        tabs={[
          {
            value: "connect",
            label: t("databases.databaseDetail.connect"),
            content: (
              <ConnectPanel database={database} credentials={credentials} />
            ),
          },
          {
            value: "overview",
            label: t("databases.databaseDetail.overview"),
            content: (
              <OverviewPanel
                database={database}
                live={live.data?.data ?? null}
                liveFailed={live.status === "error"}
                connectionHistory={connectionHistory}
              />
            ),
          },
          {
            value: "backups",
            label: t("databases.databaseDetail.backups"),
            content: <BackupsPanel database={database} />,
          },
          {
            value: "settings",
            label: t("databases.databaseDetail.settings"),
            content: <SettingsPanel database={database} />,
          },
        ]}
      />
    </div>
  );
}
