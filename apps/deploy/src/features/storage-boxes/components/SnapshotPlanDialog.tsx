import { useState } from "react";
import { CalendarClock } from "lucide-react";
import { Button } from "~/ui/Button";
import { Dialog } from "~/ui/Dialog";
import { Field } from "~/ui/Field";
import { Input } from "~/ui/Input";

interface SnapshotPlanDialogProps {
  onEnable: (input: {
    maxSnapshots: number;
    hour: number;
    minute: number;
  }) => Promise<boolean>;
}

// A daily schedule. Hetzner also supports weekly and monthly plans through the API.
export function SnapshotPlanDialog({ onEnable }: SnapshotPlanDialogProps) {
  const [open, setOpen] = useState(false);
  const [time, setTime] = useState("03:00");
  const [keep, setKeep] = useState("7");
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    const match = /^(\d{1,2}):(\d{2})$/.exec(time.trim());
    const hour = Number(match?.[1]);
    const minute = Number(match?.[2]);
    const maxSnapshots = Number(keep);
    if (!match || hour > 23 || minute > 59) {
      setError("Enter a time such as 03:00.");
      return;
    }
    if (
      !Number.isInteger(maxSnapshots) ||
      maxSnapshots < 1 ||
      maxSnapshots > 100
    ) {
      setError("Keep 1 to 100 snapshots.");
      return;
    }
    setError(null);
    if (await onEnable({ maxSnapshots, hour, minute })) setOpen(false);
  }

  return (
    <Dialog
      open={open}
      onOpenChange={setOpen}
      trigger={
        <Button variant="secondary">
          <CalendarClock />
          Schedule snapshots
        </Button>
      }
      title="Schedule daily snapshots"
      description="Takes a snapshot every day and deletes the oldest automatic one past the limit. Free; snapshots use the box's space."
    >
      <form
        noValidate
        className="flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Time (UTC)">
            <Input
              mono
              value={time}
              onChange={(event) => setTime(event.target.value)}
            />
          </Field>
          <Field label="Snapshots to keep">
            <Input
              mono
              inputMode="numeric"
              value={keep}
              onChange={(event) => setKeep(event.target.value)}
            />
          </Field>
        </div>
        {error ? (
          <p className="text-danger text-sm" role="alert">
            {error}
          </p>
        ) : null}
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="ghost" onClick={() => setOpen(false)}>
            Cancel
          </Button>
          <Button type="submit" variant="primary">
            Schedule snapshots
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
