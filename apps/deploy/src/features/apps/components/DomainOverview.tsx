import { useState } from "react";
import { ListFilter, matchesText } from "@soroi/ui";
import { useSuspenseQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { ExternalLink, Globe } from "lucide-react";
import { AddToAppMenu } from "~/features/apps/components/AddToAppMenu";
import { DOMAIN_STATUS_VIEW } from "~/features/apps/components/app-status";
import { DnsInstructions } from "~/features/apps/components/DnsInstructions";
import { useTRPC } from "~/platform/trpc-client";
import { Card } from "~/ui/Card";
import { EmptyState } from "~/ui/EmptyState";
import { GlassPanel } from "~/ui/GlassPanel";
import { PageHeader } from "~/ui/PageHeader";
import { StatusDot } from "~/ui/StatusDot";

export function DomainOverview() {
  const trpc = useTRPC();
  const { data: apps } = useSuspenseQuery(trpc.apps.list.queryOptions());
  const rows = apps.flatMap((app) =>
    app.domains.map((domain) => ({ ...domain, app })),
  );
  const [query, setQuery] = useState("");
  const shown = rows.filter((row) =>
    matchesText(query, row.domain, row.app.name),
  );

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Domains"
        description="Your domains stay at your registrar or DNS host. Point each one at its app's server with an A record. Soroi Deploy then serves it with HTTPS."
        meta={`${rows.length} ${rows.length === 1 ? "domain" : "domains"}`}
        actions={
          <>
            {rows.length > 0 ? (
              <ListFilter
                value={query}
                onChange={setQuery}
                placeholder="Filter domains"
              />
            ) : null}
            <AddToAppMenu label="Add domain" icon={Globe} tab="domains" />
          </>
        }
      />
      {rows.length === 0 ? (
        <GlassPanel brackets>
          <EmptyState
            icon={Globe}
            title="No domains yet"
            description="Open an app and add a domain in its Domains tab. Soroi Deploy then shows the record to set at your DNS host."
          />
        </GlassPanel>
      ) : (
        <ul className="flex flex-col gap-4">
          {shown.length === 0 ? (
            <li className="text-fg-subtle text-sm">
              No domain matches the filter.
            </li>
          ) : null}
          {shown.map((row) => {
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
                      <StatusDot status={view.dot} label={view.label} />
                      <Link
                        to="/apps/$appId"
                        params={{ appId: row.app.id }}
                        search={{ tab: "domains" }}
                        className="text-fg-muted hover:text-ion"
                      >
                        App {row.app.name}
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
                      Points at {ipv4 ?? "the app's server"}. HTTPS is on.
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
