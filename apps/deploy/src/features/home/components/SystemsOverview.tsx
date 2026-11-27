import type { StackOverview } from "~/features/apps/server/stack-overview";
import type { StackSelection } from "~/features/home/components/stack-selection";
import { formatCents } from "~/features/billing/format-money";
import { setupDotStatus } from "~/features/home/home";
import { DISK_TONE_TEXT } from "~/features/servers/components/DiskUsageBar";
import { serverLoad } from "~/features/servers/server-load";
import { StatusDot } from "~/ui/StatusDot";

interface SystemsOverviewProps {
  stack: StackOverview;
  onSelect: (next: StackSelection) => void;
}

const ROW =
  "rounded-control hover:bg-raised/70 -mx-2 flex min-h-12 w-full cursor-pointer items-center justify-between gap-3 px-2 text-left";

// The card column before anything is picked: every planet as a large row, so the map is
// never the only way in.
export function SystemsOverview({ stack, onSelect }: SystemsOverviewProps) {
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-1">
        <h2
          id="stack-focus-title"
          className="font-display text-fg text-lg font-medium tracking-tight"
        >
          Your systems
        </h2>
        <p className="text-fg-muted text-sm">
          Pick a planet for its apps, addresses and databases.
        </p>
      </div>
      <ul className="flex flex-col">
        {stack.servers.map((server) => {
          const apps = stack.apps.filter(
            (app) => app.server?.id === server.id,
          ).length;
          const load = serverLoad(server.appServer, server.status);
          return (
            <li key={server.id}>
              <button
                type="button"
                className={ROW}
                onClick={() => onSelect({ focus: server.id })}
              >
                <span className="flex min-w-0 flex-col">
                  <span className="text-fg truncate text-sm font-medium">
                    {server.name}
                  </span>
                  <span className="text-fg-subtle font-mono text-xs tabular-nums">
                    {apps} {apps === 1 ? "app" : "apps"}
                    {load ? ` · ${load.cpu.label} CPU` : null}
                    {load?.memory
                      ? ` · ${Math.round(load.memory.percent)}% memory`
                      : null}
                    {load?.disk ? (
                      <>
                        {" · "}
                        <span className={DISK_TONE_TEXT[load.disk.tone]}>
                          {Math.round(load.disk.percent)}% disk
                        </span>
                      </>
                    ) : null}
                  </span>
                </span>
                <span className="flex shrink-0 items-center gap-3">
                  {server.monthlyCents === null ? null : (
                    <span className="text-fg-subtle font-mono text-xs tabular-nums">
                      {formatCents(server.monthlyCents)}/mo
                    </span>
                  )}
                  <StatusDot
                    status={setupDotStatus("servers", server.status)}
                    showLabel={false}
                  />
                </span>
              </button>
            </li>
          );
        })}
        {stack.databases.map((database) => (
          <li key={database.id}>
            <button
              type="button"
              className={ROW}
              onClick={() => onSelect({ focus: database.id })}
            >
              <span className="flex min-w-0 flex-col">
                <span className="text-fg truncate text-sm font-medium">
                  {database.name}
                </span>
                <span className="text-fg-subtle font-mono text-xs">
                  Postgres {database.version}
                </span>
              </span>
              <StatusDot
                status={setupDotStatus("databases", database.status)}
                showLabel={false}
              />
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
