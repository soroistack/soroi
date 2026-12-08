import type { FormEvent } from "react";
import { useState } from "react";
import { Button, inputClasses, Modal, TextField } from "@soroi/ui";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";
import {
  DEFAULT_INTERVAL,
  INTERVALS,
  intervalLabel,
  monitorUrlProblem,
} from "~/features/monitors/monitor-input";
import { useTRPC } from "~/platform/trpc-client";

export type MonitorValues = {
  name: string;
  url: string;
  intervalSeconds: number;
  expectedStatus: number | null;
  keyword: string | null;
  slowMs: number;
};

const EMPTY: MonitorValues = {
  name: "",
  url: "https://",
  intervalSeconds: DEFAULT_INTERVAL,
  expectedStatus: null,
  keyword: null,
  slowMs: 2000,
};

function nameFromUrl(url: string) {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
}

export function MonitorDialog({
  monitorId,
  initial,
  onClose,
}: {
  monitorId?: string;
  initial?: MonitorValues;
  onClose: () => void;
}) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [values, setValues] = useState(initial ?? EMPTY);
  const [status, setStatus] = useState(
    initial?.expectedStatus?.toString() ?? "",
  );
  const [problem, setProblem] = useState<string | null>(null);
  const onError = (error: { message: string }) => setProblem(error.message);
  const refresh = () =>
    queryClient.invalidateQueries({ queryKey: trpc.monitors.pathKey() });
  const create = useMutation(
    trpc.monitors.create.mutationOptions({
      onError,
      onSuccess: async ({ id }) => {
        await refresh();
        onClose();
        toast.success("Monitor added. The first check ran.");
        void navigate({
          to: "/monitors/$monitorId",
          params: { monitorId: id },
        });
      },
    }),
  );
  const update = useMutation(
    trpc.monitors.update.mutationOptions({
      onError,
      onSuccess: async () => {
        await refresh();
        onClose();
      },
    }),
  );

  function submit(event: FormEvent) {
    event.preventDefault();
    const urlProblem = monitorUrlProblem(values.url);
    if (urlProblem) return setProblem(urlProblem);
    const expected = status.trim() === "" ? null : Number(status);
    if (
      expected !== null &&
      !(Number.isInteger(expected) && expected >= 100 && expected <= 599)
    ) {
      return setProblem(
        "The status code is a number from 100 to 599, or empty.",
      );
    }
    const input = {
      ...values,
      name: values.name.trim() || nameFromUrl(values.url),
      expectedStatus: expected,
      keyword: values.keyword?.trim() || null,
    };
    setProblem(null);
    if (monitorId) update.mutate({ id: monitorId, values: input });
    else create.mutate(input);
  }

  const set = <K extends keyof MonitorValues>(
    key: K,
    value: MonitorValues[K],
  ) => setValues((old) => ({ ...old, [key]: value }));

  return (
    <Modal
      title={monitorId ? "Edit monitor" : "Add a monitor"}
      onClose={onClose}
    >
      <form onSubmit={submit} className="flex flex-col gap-4">
        <TextField
          label="URL"
          value={values.url}
          onChange={(event) => set("url", event.target.value)}
          type="url"
          required
          autoFocus
          spellCheck={false}
        />
        <TextField
          label="Name"
          value={values.name}
          onChange={(event) => set("name", event.target.value)}
          placeholder={nameFromUrl(values.url) || "Website"}
          maxLength={80}
        />
        <div className="grid grid-cols-2 gap-4">
          <label className="flex flex-col gap-1.5">
            <span className="text-sm font-medium">Check every</span>
            <select
              className={`${inputClasses} h-10`}
              value={values.intervalSeconds}
              onChange={(event) =>
                set("intervalSeconds", Number(event.target.value))
              }
            >
              {INTERVALS.map((seconds) => (
                <option key={seconds} value={seconds}>
                  {intervalLabel(seconds)}
                </option>
              ))}
            </select>
          </label>
          <TextField
            label="Slow after (ms)"
            type="number"
            min={100}
            max={30000}
            step={100}
            value={values.slowMs}
            onChange={(event) => set("slowMs", Number(event.target.value))}
          />
        </div>
        <div className="grid grid-cols-2 gap-4">
          <TextField
            label="Expected status"
            inputMode="numeric"
            placeholder="Any 2xx"
            value={status}
            onChange={(event) => setStatus(event.target.value)}
          />
          <TextField
            label="Page must contain"
            placeholder="Optional text"
            value={values.keyword ?? ""}
            onChange={(event) => set("keyword", event.target.value)}
            maxLength={200}
          />
        </div>
        <p className="text-fg-subtle text-caption">
          Down after two failed checks in a row. Slower answers make the monitor
          degraded. Redirects are followed.
        </p>
        {problem ? <p className="text-danger text-sm">{problem}</p> : null}
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button
            type="submit"
            variant="primary"
            loading={create.isPending || update.isPending}
          >
            {monitorId ? "Save" : "Add and check"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
