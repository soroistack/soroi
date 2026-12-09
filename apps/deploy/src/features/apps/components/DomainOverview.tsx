import { useSuspenseQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { ExternalLink, Globe } from "lucide-react";
import { AddToAppMenu } from "~/features/apps/components/AddToAppMenu";
import { DOMAIN_STATUS_VIEW } from "~/features/apps/components/app-status";
import { DnsInstructions } from "~/features/apps/components/DnsInstructions";
import { useT } from "~/features/i18n/use-t";
import { useTRPC } from "~/platform/trpc-client";
import { Card } from "~/ui/Card";
import { EmptyState } from "~/ui/EmptyState";
import { GlassPanel } from "~/ui/GlassPanel";
import { PageHeader } from "~/ui/PageHeader";
import { StatusDot } from "~/ui/StatusDot";

export function DomainOverview() {
  const t = useT();
  const trpc = useTRPC();
  const { data: apps } = useSuspenseQuery(trpc.apps.list.queryOptions());
  const rows = apps.flatMap((app) =>
    app.domains.map((domain) => ({ ...domain, app })),
  );

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={t("apps.domainOverview.domains")}
        description={t("apps.domainOverview.yourDomainsStayAt")}
        meta={t("counts.domains", { count: rows.length })}
        actions={
          <AddToAppMenu
            label={t("apps.domainOverview.addDomain")}
            icon={Globe}
            tab="domains"
          />
        }
      />
      {rows.length === 0 ? (
        <GlassPanel brackets>
          <EmptyState
            icon={Globe}
            title={t("apps.domainOverview.noDomainsYet")}
            description={t("apps.domainOverview.openAnAppAnd")}
          />
        </GlassPanel>
      ) : (
        <ul className="flex flex-col gap-4">
          {rows.map((row) => {
            const view = DOMAIN_STATUS_VIEW[row.status];
            const ipv4 = row.app.server?.ipv4 ?? null;
            return (
              <li key={row.domain}>
                <Card
                  title={
                    <a
                      href={`https://${row.domain}`}
                      target="_blank"
                      rel="noreferrer"
                      className="hover:text-ion inline-flex items-center gap-1.5 font-mono"
                    >
                      {row.domain}
                      <ExternalLink aria-hidden className="size-3.5" />
                    </a>
                  }
                  description={
                    <span className="flex flex-wrap items-center gap-3">
                      <StatusDot status={view.dot} label={t(view.labelKey)} />
                      <Link
                        to="/apps/$appId"
                        params={{ appId: row.app.id }}
                        search={{ tab: "domains" }}
                        className="text-fg-muted hover:text-ion"
                      >
                        {t("apps.domainOverview.app", { name: row.app.name })}
                      </Link>
                    </span>
                  }
                >
                  {row.statusMessage ? (
                    <p className="text-fg-muted mb-3 text-[0.8125rem]">
                      {row.statusMessage}
                    </p>
                  ) : null}
                  {row.status !== "active" && ipv4 ? (
                    <DnsInstructions domain={row.domain} ipv4={ipv4} />
                  ) : null}
                  {row.status === "active" ? (
                    <p className="text-fg-muted text-[0.8125rem]">
                      {t("apps.domainOverview.pointsAt")}
                      {ipv4 ?? "the app's server"}
                      {t("apps.domainOverview.httpsIsOn")}
                    </p>
                  ) : null}
                </Card>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
