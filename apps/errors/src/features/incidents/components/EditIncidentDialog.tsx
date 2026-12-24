import type { FormEvent } from "react";
import type { IncidentImpact } from "~/features/incidents/statuses";
import { useState } from "react";
import { Button, inputClasses, Modal, TextField } from "@soroi/ui";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { MonitorPicker } from "~/features/incidents/components/MonitorPicker";
import { IMPACT_LABELS, INCIDENT_IMPACTS } from "~/features/incidents/statuses";
import { useZone } from "~/features/session/components/use-zone";
import {
  fromLocalInput,
  toLocalInput,
  zoneLabel,
} from "~/features/time/format";
import { useTRPC } from "~/platform/trpc-client";

export function EditIncidentDialog({
  incident,
  onClose,
}: {
  incident: {
    id: string;
    kind: "incident" | "maintenance";
    title: string;
    impact: string;
    startsAt: Date;
    endsAt: Date | null;
    monitors: { id: string }[];
  };
  onClose: () => void;
}) {
  const trpc = useTRPC();
  const zone = useZone();
  const queryClient = useQueryClient();
  const [title, setTitle] = useState(incident.title);
  const [impact, setImpact] = useState(incident.impact as IncidentImpact);
  const [monitors, setMonitors] = useState(
    incident.monitors.map((item) => item.id),
  );
  const [startsAt, setStartsAt] = useState(
    toLocalInput(incident.startsAt, zone),
  );
  const [endsAt, setEndsAt] = useState(
    toLocalInput(incident.endsAt ?? incident.startsAt, zone),
  );
  const [problem, setProblem] = useState<string | null>(null);
  const edit = useMutation(
    trpc.incidents.edit.mutationOptions({
      onError: (error) => setProblem(error.message),
      onSuccess: async () => {
        await queryClient.invalidateQueries({
          queryKey: trpc.incidents.pathKey(),
        });
        await queryClient.invalidateQueries({
          queryKey: trpc.monitors.pathKey(),
        });
        onClose();
      },
    }),
  );

  function submit(event: FormEvent) {
    event.preventDefault();
    const maintenance = incident.kind === "maintenance";
    edit.mutate({
      id: incident.id,
      values: {
        title,
        monitorIds: monitors,
        impact: maintenance ? undefined : impact,
        startsAt: maintenance
          ? (fromLocalInput(startsAt, zone) ?? undefined)
          : undefined,
        endsAt: maintenance
          ? (fromLocalInput(endsAt, zone) ?? undefined)
          : undefined,
      },
    });
  }

  return (
    <Modal title="Edit" onClose={onClose} wide>
      <form onSubmit={submit} className="flex flex-col gap-4">
        <TextField
          label="Title"
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          required
          maxLength={160}
        />
        {incident.kind === "incident" ? (
          <label className="flex flex-col gap-1.5">
            <span className="text-sm font-medium">Impact</span>
            <select
              className={`${inputClasses} h-10`}
              value={impact}
              onChange={(event) =>
                setImpact(event.target.value as IncidentImpact)
              }
            >
              {INCIDENT_IMPACTS.map((value) => (
                <option key={value} value={value}>
                  {IMPACT_LABELS[value]}
                </option>
              ))}
            </select>
          </label>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField
              label={`Starts (${zoneLabel(zone)})`}
              type="datetime-local"
              value={startsAt}
              onChange={(event) => setStartsAt(event.target.value)}
              required
            />
            <TextField
              label={`Ends (${zoneLabel(zone)})`}
              type="datetime-local"
              value={endsAt}
              onChange={(event) => setEndsAt(event.target.value)}
              required
            />
          </div>
        )}
        <MonitorPicker value={monitors} onChange={setMonitors} />
        {problem ? <p className="text-danger text-sm">{problem}</p> : null}
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" loading={edit.isPending}>
            Save
          </Button>
        </div>
      </form>
    </Modal>
  );
}
