import type { SetupItem } from "~/features/home/components/SetupGroupRow";
import { useSuspenseQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Database, Globe, HardDrive, Server } from "lucide-react";
import { formatCents } from "~/features/billing/format-money";
import { SetupGroupRow } from "~/features/home/components/SetupGroupRow";
import { SETUP_STATUS_LABELS, setupDotStatus } from "~/features/home/home";
import { SERVER_STATUS_LABELS } from "~/features/servers/servers";
import { useTRPC } from "~/platform/trpc-client";
import { GlassPanel } from "~/ui/GlassPanel";

// What runs in the workspace, by plain group, with monthly totals. Each row opens its page.
export function YourSetup() {
  const trpc = useTRPC();
  const { data } = useSuspenseQuery(trpc.home.setup.queryOptions());
  const { groups, totals } = data;

  const servers: SetupItem[] = groups.servers.map((row) => ({
    ...row,
    status: setupDotStatus("servers", row.status),
    statusLabel: SERVER_STATUS_LABELS[row.status],
    link: { to: "/servers/$serverId", params: { serverId: row.id } },
  }));
  const databases: SetupItem[] = groups.databases.map((row) => ({
    ...row,
    status: setupDotStatus("databases", row.status),
    statusLabel: SETUP_STATUS_LABELS[row.status],
    link: { to: "/databases/$databaseId", params: { databaseId: row.id } },
  }));
  const domains: SetupItem[] = groups.domains.map((row) => ({
    ...row,
    status: setupDotStatus("domains", row.status),
    statusLabel: SETUP_STATUS_LABELS[row.status],
    link: { to: "/domains/$zoneId", params: { zoneId: row.id } },
  }));
  const storage: SetupItem[] = groups.storage.map((row) => ({
    ...row,
    status: setupDotStatus("storage", row.status),
    link:
      row.kind === "volume"
        ? { to: "/volumes/$volumeId", params: { volumeId: row.id } }
        : {
            to: "/storage-boxes/$storageBoxId",
            params: { storageBoxId: row.id },
          },
  }));
  const empty =
    servers.length + databases.length + domains.length + storage.length === 0;

  return (
    <section
      aria-labelledby="your-setup-heading"
      className="flex flex-col gap-4"
    >
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h2
          id="your-setup-heading"
          className="font-display text-fg text-lg font-medium tracking-tight"
        >
          Your setup
        </h2>
        <p className="text-fg-muted text-sm">
          About{" "}
          <span className="text-fg font-mono tabular-nums">
            {formatCents(data.monthlyCents)}
          </span>{" "}
          per month, excl. VAT ·{" "}
          <Link
            to="/billing"
            className="hover:text-fg underline-offset-4 hover:underline"
          >
            Billing
          </Link>
        </p>
      </div>
      <GlassPanel brackets className="px-5 py-1">
        {empty ? (
          <p className="text-fg-muted py-5 text-sm">
            Nothing running yet. Start with a card above, or{" "}
            <Link
              to="/launch"
              className="text-fg underline-offset-4 hover:underline"
            >
              set up a whole project
            </Link>
            .
          </p>
        ) : (
          <>
            <SetupGroupRow
              icon={Server}
              label="Servers"
              link={{ to: "/servers" }}
              items={servers}
              monthlyCents={totals.servers}
            />
            <SetupGroupRow
              icon={Database}
              label="Databases"
              link={{ to: "/databases" }}
              items={databases}
              monthlyCents={totals.databases}
            />
            <SetupGroupRow
              icon={Globe}
              label="Domains"
              link={{ to: "/domains" }}
              items={domains}
              monthlyCents={0}
              free
            />
            <SetupGroupRow
              icon={HardDrive}
              label="Storage"
              link={{ to: "/storage" }}
              items={storage}
              monthlyCents={totals.storage}
            />
          </>
        )}
      </GlassPanel>
    </section>
  );
}
