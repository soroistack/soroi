import { useState } from "react";
import { Button, ListFilter, matchesText, PageHeader } from "@soroi/ui";
import { useSuspenseQuery } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { MonitorDialog } from "~/features/monitors/components/MonitorDialog";
import { MonitorRow } from "~/features/monitors/components/MonitorRow";
import { StateDot } from "~/features/monitors/components/StateMark";
import { summaryOf } from "~/features/monitors/states";
import { useTRPC } from "~/platform/trpc-client";

export const LIVE_MS = 30_000;

export function MonitorsPage() {
  const trpc = useTRPC();
  const { data: monitors } = useSuspenseQuery({
    ...trpc.monitors.list.queryOptions(),
    refetchInterval: LIVE_MS,
  });
  const [adding, setAdding] = useState(false);
  const [query, setQuery] = useState("");
  const shown = monitors.filter((item) =>
    matchesText(query, item.name, item.url),
  );
  const running = monitors.filter((item) => !item.paused);
  const summary = summaryOf(running.map((item) => item.state));
  const down = running.filter((item) => item.state === "down").length;
  const degraded = running.filter((item) => item.state === "degraded").length;
  const headline =
    monitors.length === 0
      ? "Add a URL and Status checks it every few minutes."
      : down + degraded === 0
        ? summary.text
        : [down ? `${down} down` : "", degraded ? `${degraded} degraded` : ""]
            .filter(Boolean)
            .join(", ");

  return (
    <>
      <PageHeader
        title="Monitors"
        description={
          <span className="inline-flex items-center gap-2">
            {monitors.length > 0 ? <StateDot state={summary.state} /> : null}
            {headline}
          </span>
        }
        actions={
          <>
            {monitors.length > 0 ? (
              <ListFilter
                value={query}
                onChange={setQuery}
                placeholder="Filter monitors"
              />
            ) : null}
            <Button variant="primary" onClick={() => setAdding(true)}>
              <Plus />
              Add monitor
            </Button>
          </>
        }
      />
      {monitors.length === 0 ? (
        <div className="rounded-panel bg-surface/70 flex flex-col items-start gap-3 px-6 py-8">
          <p className="font-medium">No monitors yet</p>
          <p className="text-fg-muted max-w-xl">
            A monitor checks one URL: its HTTP status, how fast it answers and,
            if you want, a text on the page. Then pick monitors for a public
            status page.
          </p>
          <Button variant="primary" onClick={() => setAdding(true)}>
            <Plus />
            Add your first monitor
          </Button>
        </div>
      ) : (
        <ul className="rounded-panel bg-surface/70 flex flex-col p-1.5">
          {shown.length === 0 ? (
            <li className="text-fg-subtle px-4 py-6 text-center text-sm">
              No monitor matches the filter.
            </li>
          ) : null}
          {shown.map((item) => (
            <MonitorRow key={item.id} item={item} />
          ))}
        </ul>
      )}
      {adding ? <MonitorDialog onClose={() => setAdding(false)} /> : null}
    </>
  );
}
