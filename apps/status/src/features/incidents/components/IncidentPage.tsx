import { useState } from "react";
import { Button, ConfirmButton, PageHeader } from "@soroi/ui";
import {
  useMutation,
  useQueryClient,
  useSuspenseQuery,
} from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import { ArrowLeft, Pencil } from "lucide-react";
import { toast } from "sonner";
import { EditIncidentDialog } from "~/features/incidents/components/EditIncidentDialog";
import { PostmortemSection } from "~/features/incidents/components/PostmortemSection";
import { StatusLabel } from "~/features/incidents/components/StatusLabel";
import { Timeline } from "~/features/incidents/components/Timeline";
import { UpdateForm } from "~/features/incidents/components/UpdateForm";
import { IMPACT_LABELS } from "~/features/incidents/statuses";
import { useZone } from "~/features/session/components/use-zone";
import { dateTime, duration } from "~/features/time/format";
import { useTRPC } from "~/platform/trpc-client";

export function IncidentPage({ incidentId }: { incidentId: string }) {
  const trpc = useTRPC();
  const zone = useZone();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const { data: item } = useSuspenseQuery(
    trpc.incidents.get.queryOptions({ id: incidentId }),
  );
  const [editing, setEditing] = useState(false);
  const remove = useMutation(
    trpc.incidents.remove.mutationOptions({
      onError: (error) => toast.error(error.message),
      onSuccess: async () => {
        await queryClient.invalidateQueries({
          queryKey: trpc.incidents.pathKey(),
        });
        await queryClient.invalidateQueries({
          queryKey: trpc.monitors.pathKey(),
        });
        void navigate({ to: "/incidents" });
      },
    }),
  );
  const maintenance = item.kind === "maintenance";
  const facts = [
    maintenance
      ? [
          "Window",
          `${dateTime(item.startsAt, zone)} to ${item.endsAt ? dateTime(item.endsAt, zone) : "open"}`,
        ]
      : ["Impact", IMPACT_LABELS[item.impact as "down"] ?? item.impact],
    [
      "Monitors",
      item.monitors.length > 0
        ? item.monitors.map((monitor) => monitor.name).join(", ")
        : "All monitors",
    ],
    maintenance ? null : ["Started", dateTime(item.startsAt, zone)],
    item.resolvedAt && !maintenance
      ? [
          "Resolved",
          `${dateTime(item.resolvedAt, zone)}, after ${duration(item.startsAt, item.resolvedAt)}`,
        ]
      : null,
  ].filter((fact): fact is [string, string] => fact !== null);

  return (
    <>
      <Link
        to="/incidents"
        className="text-fg-muted hover:text-fg text-caption -mb-4 inline-flex w-fit items-center gap-1.5"
      >
        <ArrowLeft className="size-3.5" />
        Incidents
      </Link>
      <PageHeader
        title={item.title}
        description={
          <StatusLabel
            kind={item.kind}
            status={item.status}
            impact={item.impact}
            className="text-sm"
          />
        }
        actions={
          <Button size="sm" onClick={() => setEditing(true)}>
            <Pencil />
            Edit
          </Button>
        }
      />
      <dl className="grid gap-x-8 gap-y-3 sm:grid-cols-2">
        {facts.map(([label, value]) => (
          <div key={label} className="flex flex-col gap-0.5">
            <dt className="text-fg-subtle text-caption">{label}</dt>
            <dd className="text-sm">{value}</dd>
          </div>
        ))}
      </dl>
      <UpdateForm
        key={item.status}
        incidentId={item.id}
        kind={item.kind}
        status={item.status}
      />
      <section className="flex flex-col gap-4">
        <h2 className="font-display text-lg font-medium tracking-tight">
          Updates
        </h2>
        <Timeline updates={item.updates} zone={zone} />
      </section>
      {maintenance ? null : (
        <PostmortemSection
          incidentId={item.id}
          title={item.title}
          postmortem={item.postmortem}
          postmortemAt={item.postmortemAt}
          zone={zone}
        />
      )}
      <div className="flex justify-end">
        <ConfirmButton
          size="sm"
          variant="ghost"
          confirmLabel="Delete it from every page"
          onConfirm={() => remove.mutate({ id: item.id })}
          loading={remove.isPending}
        >
          Delete {maintenance ? "maintenance" : "incident"}
        </ConfirmButton>
      </div>
      {editing ? (
        <EditIncidentDialog incident={item} onClose={() => setEditing(false)} />
      ) : null}
    </>
  );
}
