import type { IncidentKind } from "~/features/incidents/statuses";
import { useState } from "react";
import { Button, PageHeader } from "@soroi/ui";
import { useSuspenseQuery } from "@tanstack/react-query";
import { CalendarClock, Siren } from "lucide-react";
import { IncidentList } from "~/features/incidents/components/IncidentList";
import { NewIncidentDialog } from "~/features/incidents/components/NewIncidentDialog";
import { isFinal } from "~/features/incidents/statuses";
import { useTRPC } from "~/platform/trpc-client";

export function IncidentsPage() {
  const trpc = useTRPC();
  const { data: items } = useSuspenseQuery(
    trpc.incidents.list.queryOptions({}),
  );
  const [creating, setCreating] = useState<IncidentKind | null>(null);
  const open = items.filter(
    (item) => item.kind === "incident" && !isFinal(item.status),
  );
  const maintenance = items
    .filter((item) => item.kind === "maintenance" && !isFinal(item.status))
    .sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime());
  const past = items.filter((item) => isFinal(item.status));
  const sections = [
    ["Open", open],
    ["Maintenance", maintenance],
    ["Past", past],
  ] as const;

  return (
    <>
      <PageHeader
        title="Incidents"
        description="Tell your users what is wrong and what you are doing. Updates show on your status pages."
        actions={
          <>
            <Button onClick={() => setCreating("maintenance")}>
              <CalendarClock />
              Schedule maintenance
            </Button>
            <Button variant="primary" onClick={() => setCreating("incident")}>
              <Siren />
              Open incident
            </Button>
          </>
        }
      />
      {items.length === 0 ? (
        <div className="rounded-panel bg-surface/70 flex flex-col gap-2 px-6 py-8">
          <p className="font-medium">No incidents</p>
          <p className="text-fg-muted max-w-xl">
            Open an incident when something breaks, and post updates until it is
            resolved. Plan maintenance ahead, so its checks do not count as
            downtime.
          </p>
        </div>
      ) : (
        sections.map(([title, list]) =>
          list.length > 0 ? (
            <section key={title} className="flex flex-col gap-3">
              <h2 className="font-display text-lg font-medium tracking-tight">
                {title}
              </h2>
              <IncidentList items={list} />
            </section>
          ) : null,
        )
      )}
      {creating ? (
        <NewIncidentDialog kind={creating} onClose={() => setCreating(null)} />
      ) : null}
    </>
  );
}
