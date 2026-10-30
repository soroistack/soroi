import type { StackOverview } from "~/features/apps/server/stack-overview";
import type { OrbitSelection } from "~/features/home/components/orbit-selection";
import { Link } from "@tanstack/react-router";
import { ArrowRight, X } from "lucide-react";
import { databaseKindLabel } from "~/features/databases/database-status";
import { FocusSection } from "~/features/home/components/FocusSection";
import { SETUP_STATUS_LABELS, setupDotStatus } from "~/features/home/home";
import { buttonVariants } from "~/ui/button-variants";
import { IconButton } from "~/ui/IconButton";
import { StatusDot } from "~/ui/StatusDot";

interface DatabaseFocusCardProps {
  database: StackOverview["databases"][number];
  stack: StackOverview;
  onSelect: (next: OrbitSelection) => void;
  onClose: () => void;
}

// A managed database and the servers that reach it over their private network.
export function DatabaseFocusCard({
  database,
  stack,
  onSelect,
  onClose,
}: DatabaseFocusCardProps) {
  const servers = stack.servers.filter((server) =>
    server.networks.some((net) => database.networks.includes(net)),
  );
  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-1.5">
          <h2
            id="orbit-focus-title"
            className="font-display text-fg truncate text-xl font-medium tracking-tight"
          >
            {database.name}
          </h2>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <StatusDot
              status={setupDotStatus("databases", database.status)}
              label={SETUP_STATUS_LABELS[database.status]}
            />
            <span className="text-fg-subtle font-mono text-xs">
              {database.location}
            </span>
          </div>
        </div>
        <IconButton label="Close details" icon={<X />} onClick={onClose} />
      </div>

      <dl className="border-line grid grid-cols-2 gap-3 border-y py-3">
        <div className="flex flex-col gap-0.5">
          <dt className="text-fg-subtle text-xs">Kind</dt>
          <dd className="text-fg text-sm">
            {databaseKindLabel(database.version, database.serverType)}
          </dd>
        </div>
        <div className="flex flex-col gap-0.5">
          <dt className="text-fg-subtle text-xs">Disk</dt>
          <dd className="text-fg font-mono text-sm tabular-nums">
            {database.volumeGb} GB
          </dd>
        </div>
      </dl>

      <FocusSection title="Servers on its private network">
        {servers.length > 0 ? (
          <ul className="flex flex-col">
            {servers.map((server) => (
              <li key={server.id}>
                <button
                  type="button"
                  onClick={() => onSelect({ focus: server.id })}
                  className="rounded-control hover:bg-raised/70 -mx-2 flex min-h-11 w-full cursor-pointer items-center justify-between gap-3 px-2 text-left text-sm"
                >
                  <span className="text-fg truncate">{server.name}</span>
                  <StatusDot
                    status={setupDotStatus("servers", server.status)}
                    className="shrink-0"
                  />
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-fg-muted text-sm">
            None yet. Apps reach it over its public address, if that is on.
          </p>
        )}
      </FocusSection>

      <Link
        to="/databases/$databaseId"
        params={{ databaseId: database.id }}
        className={buttonVariants({ variant: "secondary", size: "md" })}
      >
        Open database
        <ArrowRight />
      </Link>
    </div>
  );
}
