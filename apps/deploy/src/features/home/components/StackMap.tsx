import type { StackOverview } from "~/features/apps/server/stack-overview";
import type { StackSelection } from "~/features/home/components/stack-selection";
import { useMemo } from "react";
import { appStateView } from "~/features/apps/components/app-status";
import {
  DOKKR_APP_ID,
  useDokkrApp,
} from "~/features/dokkr-host/components/use-dokkr-app";
import { LaunchPad } from "~/features/home/components/LaunchPad";
import { stackInputOf } from "~/features/home/components/stack-input";
import { layoutStackMap } from "~/features/home/components/stack-map-layout";
import { StackMapCanvas } from "~/features/home/components/StackMapCanvas";
import { SETUP_STATUS_LABELS, setupDotStatus } from "~/features/home/home";
import { SERVER_STATUS_LABELS } from "~/features/servers/servers";
import { RESOURCE_STATUSES } from "~/ui/resource-status";

interface StackMapProps {
  stack: StackOverview;
  selection: StackSelection;
  onSelect: (next: StackSelection) => void;
}

function plural(count: number, noun: string) {
  return `${count} ${noun}${count === 1 ? "" : "s"}`;
}

// The user's stack as a small solar system. Servers are planets sized by memory and lit by
// CPU, apps ring them as moons, a shared Postgres is a cube on the outer ring, and a managed
// database is a small planet tied to the servers on its private network.
// Both drawings render on the server; a container query shows the one that fits.
export function StackMap({ stack, selection, onSelect }: StackMapProps) {
  const dokkr = useDokkrApp();
  const { wide, narrow, labels } = useMemo(() => {
    const input = stackInputOf(
      stack,
      dokkr ? { id: DOKKR_APP_ID, ...dokkr } : null,
    );
    const entries: [string, { label: string; sublabel: string }][] = [];
    for (const server of stack.servers) {
      const appCount =
        stack.apps.filter((app) => app.server?.id === server.id).length +
        (dokkr?.serverId === server.id ? 1 : 0);
      const cpu = server.appServer?.cpuPercent;
      const status =
        SERVER_STATUS_LABELS[server.status] ??
        RESOURCE_STATUSES[setupDotStatus("servers", server.status)].label;
      entries.push([
        server.id,
        {
          label: `Server ${server.name}, ${status}, ${plural(appCount, "app")}${cpu == null ? "" : `, CPU ${Math.round(cpu)}%`}`,
          sublabel:
            cpu == null
              ? server.serverType.name.toUpperCase()
              : `${Math.round(cpu)}% CPU`,
        },
      ]);
    }
    if (dokkr?.serverId) {
      entries.push([
        DOKKR_APP_ID,
        { label: "App Dokkr, running", sublabel: "" },
      ]);
    }
    for (const app of stack.apps) {
      entries.push([
        app.id,
        { label: `App ${app.name}, ${appStateView(app).label}`, sublabel: "" },
      ]);
    }
    for (const database of stack.databases) {
      const status =
        SETUP_STATUS_LABELS[database.status] ??
        RESOURCE_STATUSES[setupDotStatus("databases", database.status)].label;
      entries.push([
        database.id,
        {
          label: `Database ${database.name}, ${status}`,
          sublabel: `Postgres ${database.version}`,
        },
      ]);
    }
    return {
      wide: layoutStackMap(input, "wide"),
      narrow: layoutStackMap(input, "narrow"),
      labels: Object.fromEntries(entries),
    };
  }, [stack, dokkr]);

  if (wide.planets.length === 0 && wide.databases.length === 0) {
    return <LaunchPad />;
  }

  return (
    <div className="@container w-full">
      <StackMapCanvas
        layout={wide}
        labels={labels}
        selection={selection}
        onSelect={onSelect}
        className="hidden @min-[34rem]:block"
      />
      <StackMapCanvas
        layout={narrow}
        labels={labels}
        selection={selection}
        onSelect={onSelect}
        className="mx-auto block max-w-md @min-[34rem]:hidden"
      />
    </div>
  );
}
