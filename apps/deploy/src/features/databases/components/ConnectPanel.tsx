import type { CredentialReveal } from "~/features/databases/components/use-credential-reveal";
import type { DatabaseDetailData } from "~/features/databases/database-types";
import { useState } from "react";
import { useSuspenseQuery } from "@tanstack/react-query";
import { Eye } from "lucide-react";
import { ConnectionSnippets } from "~/features/databases/components/ConnectionSnippets";
import { RotatePasswordButton } from "~/features/databases/components/RotatePasswordButton";
import { connectionString } from "~/features/databases/connection-snippets";
import { useT } from "~/features/i18n/use-t";
import { useTRPC } from "~/platform/trpc-client";
import { Alert } from "~/ui/Alert";
import { Button } from "~/ui/Button";
import { Card } from "~/ui/Card";
import { CopyButton } from "~/ui/CopyButton";
import { GlassPanel } from "~/ui/GlassPanel";
import { Select } from "~/ui/Select";

interface ConnectPanelProps {
  database: DatabaseDetailData;
  credentials: CredentialReveal;
}

type Route = "private" | "public";

export function ConnectPanel({ database, credentials }: ConnectPanelProps) {
  const t = useT();
  const trpc = useTRPC();
  const { data: info } = useSuspenseQuery(
    trpc.databases.connectionInfo.queryOptions({ id: database.id }),
  );
  const [route, setRoute] = useState<Route>("private");
  const host =
    route === "public" && info.publicHost ? info.publicHost : info.host;
  // The revealed password belongs to one role. Other roles keep the placeholder.
  const password =
    credentials.revealed?.role === info.user
      ? credentials.revealed.password
      : null;

  if (!host) {
    return (
      <Alert tone="info">
        {t("databases.connectPanel.theAddressAppearsHere")}
      </Alert>
    );
  }

  const parts = {
    host,
    port: info.port,
    database: info.database,
    user: info.user,
    password,
  };
  const fields = [
    { label: t("databases.connectPanel.host"), value: host },
    { label: t("databases.connectPanel.port"), value: String(info.port) },
    {
      label: t("databases.connectPanel.database"),
      value: info.database,
    },
    { label: t("databases.connectPanel.user"), value: info.user },
    { label: "SSL mode", value: info.sslmode },
  ];

  return (
    <div className="grid gap-4 lg:grid-cols-5">
      <GlassPanel
        brackets
        className="flex flex-col gap-4 p-4 sm:p-5 lg:col-span-3"
      >
        <header className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-fg text-base font-semibold">
            {t("databases.connectPanel.connection")}
          </h2>
          {info.publicHost ? (
            <Select
              className="w-56"
              items={[
                {
                  value: "private",
                  label: t(
                    "databases.connectPanel.fromYourServers",
                  ),
                },
                {
                  value: "public",
                  label: t(
                    "databases.connectPanel.fromTheInternet",
                  ),
                },
              ]}
              value={route}
              onValueChange={setRoute}
            />
          ) : null}
        </header>
        <div className="flex flex-col gap-2">
          <span className="text-fg-muted text-sm">
            {t("databases.connectPanel.connectionString")}
          </span>
          <div className="bg-raised/60 rounded-control flex items-start gap-2 px-3 py-2">
            <code className="text-fg min-w-0 flex-1 font-mono text-sm break-all">
              {connectionString(parts, { mask: password === null })}
            </code>
            <CopyButton
              value={connectionString(parts)}
              label={t("databases.connectPanel.connectionString2")}
            />
          </div>
          <div className="flex flex-wrap items-center gap-3">
            {credentials.pending?.role === info.user ? (
              <Button
                size="sm"
                variant="secondary"
                loading={credentials.revealing}
                onClick={credentials.reveal}
              >
                <Eye />
                {t("databases.connectPanel.revealOnce")}
              </Button>
            ) : password === null ? (
              <RotatePasswordButton database={database} />
            ) : null}
            <p className="text-fg-subtle text-[0.8125rem]">
              {password === null
                ? t(
                    "databases.connectPanel.soroiDeployKeepsNo",
                  )
                : t(
                    "databases.connectPanel.thePasswordShowsOnly",
                  )}
            </p>
          </div>
        </div>
        <dl className="grid gap-2 sm:grid-cols-2">
          {fields.map((field) => (
            <div
              key={field.label}
              className="bg-raised/40 rounded-control flex items-center justify-between gap-2 px-3 py-2"
            >
              <dt className="text-fg-muted text-sm">{field.label}</dt>
              <dd className="flex min-w-0 items-center gap-1">
                <span className="text-fg truncate font-mono text-sm">
                  {field.value}
                </span>
                <CopyButton value={field.value} label={field.label} />
              </dd>
            </div>
          ))}
        </dl>
        <p className="text-fg-muted text-sm">
          {database.publicAccess
            ? t(
                "databases.connectPanel.yourServersConnectOver",
              )
            : t(
                "databases.connectPanel.onlyYourServersIn",
              )}
        </p>
      </GlassPanel>
      <div className="flex flex-col gap-4 lg:col-span-2">
        <Card
          title={t("databases.connectPanel.code")}
          description={t("databases.connectPanel.pasteIntoYourApp")}
        >
          <ConnectionSnippets parts={parts} />
        </Card>
      </div>
    </div>
  );
}
