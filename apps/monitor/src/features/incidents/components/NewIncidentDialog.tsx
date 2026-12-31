import type { FormEvent } from "react";
import type {
  IncidentImpact,
  IncidentKind,
  IncidentStatus,
} from "~/features/incidents/statuses";
import { useState } from "react";
import { Button, inputClasses, Modal, TextField } from "@soroi/ui";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { MonitorPicker } from "~/features/incidents/components/MonitorPicker";
import {
  IMPACT_LABELS,
  INCIDENT_IMPACTS,
  INCIDENT_STATUSES,
  STATUS_LABELS,
} from "~/features/incidents/statuses";
import { useZone } from "~/features/session/components/use-zone";
import {
  fromLocalInput,
  toLocalInput,
  zoneLabel,
} from "~/features/time/format";
import { useTRPC } from "~/platform/trpc-client";

const HOUR = 60 * 60_000;

function nextFullHour(offsetHours: number) {
  const now = Date.now();
  return new Date(Math.ceil(now / HOUR) * HOUR + offsetHours * HOUR);
}

export function NewIncidentDialog({
  kind,
  monitorIds = [],
  onClose,
}: {
  kind: IncidentKind;
  monitorIds?: string[];
  onClose: () => void;
}) {
  const trpc = useTRPC();
  const zone = useZone();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [id] = useState(() => crypto.randomUUID());
  const [title, setTitle] = useState("");
  const [impact, setImpact] = useState<IncidentImpact>("degraded");
  const [status, setStatus] = useState<IncidentStatus>("investigating");
  const [body, setBody] = useState("");
  const [monitors, setMonitors] = useState(monitorIds);
  const [startsAt, setStartsAt] = useState(() =>
    toLocalInput(nextFullHour(24), zone),
  );
  const [endsAt, setEndsAt] = useState(() =>
    toLocalInput(nextFullHour(25), zone),
  );
  const [problem, setProblem] = useState<string | null>(null);
  const create = useMutation(
    trpc.incidents.create.mutationOptions({
      onError: (error) => setProblem(error.message),
      onSuccess: async ({ id }) => {
        await queryClient.invalidateQueries({
          queryKey: trpc.incidents.pathKey(),
        });
        await queryClient.invalidateQueries({
          queryKey: trpc.monitors.pathKey(),
        });
        onClose();
        void navigate({
          to: "/incidents/$incidentId",
          params: { incidentId: id },
        });
      },
    }),
  );

  function submit(event: FormEvent) {
    event.preventDefault();
    if (kind === "incident") {
      create.mutate({
        id,
        kind,
        title,
        impact,
        status,
        body,
        monitorIds: monitors,
      });
      return;
    }
    const start = fromLocalInput(startsAt, zone);
    const end = fromLocalInput(endsAt, zone);
    if (!start || !end) return setProblem("Pick a start and an end.");
    create.mutate({
      id,
      kind,
      title,
      body,
      monitorIds: monitors,
      startsAt: start,
      endsAt: end,
    });
  }

  return (
    <Modal
      title={kind === "incident" ? "Open an incident" : "Schedule maintenance"}
      onClose={onClose}
      wide
    >
      <form onSubmit={submit} className="flex flex-col gap-4">
        <TextField
          label="Title"
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          placeholder={
            kind === "incident"
              ? "Slow loading of the dashboard"
              : "Database upgrade"
          }
          required
          autoFocus
          maxLength={160}
        />
        {kind === "incident" ? (
          <div className="grid gap-4 sm:grid-cols-2">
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
            <label className="flex flex-col gap-1.5">
              <span className="text-sm font-medium">Status</span>
              <select
                className={`${inputClasses} h-10`}
                value={status}
                onChange={(event) =>
                  setStatus(event.target.value as IncidentStatus)
                }
              >
                {INCIDENT_STATUSES.map((value) => (
                  <option key={value} value={value}>
                    {STATUS_LABELS[value]}
                  </option>
                ))}
              </select>
            </label>
          </div>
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
        <label className="flex flex-col gap-1.5">
          <span className="text-sm font-medium">First update</span>
          <textarea
            className={`${inputClasses} min-h-28 py-2`}
            value={body}
            onChange={(event) => setBody(event.target.value)}
            placeholder={
              kind === "incident"
                ? "We are investigating slow loading of the dashboard."
                : "We will upgrade the database. The app may be slow for a few minutes."
            }
            required
            maxLength={5000}
          />
          <span className="text-fg-subtle text-caption">
            It shows on the public status pages. Markdown works.
          </span>
        </label>
        <MonitorPicker value={monitors} onChange={setMonitors} />
        {problem ? <p className="text-danger text-sm">{problem}</p> : null}
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" loading={create.isPending}>
            {kind === "incident" ? "Open incident" : "Schedule"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
