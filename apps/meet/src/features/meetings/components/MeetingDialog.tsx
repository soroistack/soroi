import type { MeetingSummary } from "~/features/meetings/server/service";
import { useState } from "react";
import { Button, cn, ConfirmButton, inputClasses, Modal } from "@soroi/ui";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useZone } from "~/features/session/components/use-zone";
import { fromLocalInput, toLocalInput } from "~/features/time/format";
import { useTRPC } from "~/platform/trpc-client";

const field = cn(inputClasses, "h-10");

const LENGTHS = [15, 30, 45, 60, 90, 120, 180];

function lengthLabel(minutes: number) {
  if (minutes < 60) return `${minutes} min`;
  const hours = minutes / 60;
  return Number.isInteger(hours)
    ? `${hours} h`
    : `${Math.floor(hours)} h 30 min`;
}

// The next full half hour, so a new meeting starts at a round time.
function nextSlot(now: Date) {
  const next = new Date(now);
  next.setSeconds(0, 0);
  next.setMinutes(next.getMinutes() < 30 ? 30 : 60);
  return next;
}

// Plans a meeting, or edits one. Without a time it is a meeting you start at once.
export function MeetingDialog({
  meeting,
  onClose,
}: {
  meeting: MeetingSummary | null;
  onClose: () => void;
}) {
  const trpc = useTRPC();
  const zone = useZone();
  const queryClient = useQueryClient();
  const start = meeting?.startsAt ?? nextSlot(new Date());
  const initialLength =
    meeting?.startsAt && meeting.endsAt
      ? Math.round(
          (meeting.endsAt.getTime() - meeting.startsAt.getTime()) / 60_000,
        )
      : 30;
  const [title, setTitle] = useState(meeting?.title ?? "");
  const [planned, setPlanned] = useState(
    meeting ? meeting.startsAt !== null : true,
  );
  const [startText, setStartText] = useState(toLocalInput(start, zone));
  const [length, setLength] = useState(initialLength);
  const lengths = LENGTHS.includes(length)
    ? LENGTHS
    : [...LENGTHS, length].sort((a, b) => a - b);

  const done = {
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: trpc.meetings.list.queryKey(),
      });
      onClose();
    },
    onError: (error: { message: string }) => toast.error(error.message),
  };
  const create = useMutation(trpc.meetings.create.mutationOptions(done));
  const update = useMutation(trpc.meetings.update.mutationOptions(done));
  const remove = useMutation(trpc.meetings.remove.mutationOptions(done));

  function save() {
    let startsAt: Date | null = null;
    let endsAt: Date | null = null;
    if (planned) {
      startsAt = fromLocalInput(startText, zone);
      if (!startsAt) return toast.error("Pick a day and a time.");
      endsAt = new Date(startsAt.getTime() + length * 60_000);
    }
    const values = { title: title.trim(), startsAt, endsAt };
    if (meeting) update.mutate({ id: meeting.id, ...values });
    else create.mutate(values);
  }

  return (
    <Modal
      title={meeting ? "Edit meeting" : "Plan a meeting"}
      onClose={onClose}
    >
      <form
        className="flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          save();
        }}
      >
        <input
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          placeholder="Title, like Weekly sync"
          aria-label="Title"
          autoFocus
          maxLength={120}
          className={cn(inputClasses, "h-11 text-base font-medium")}
        />
        <label className="flex w-fit cursor-pointer items-center gap-2.5 text-sm">
          <input
            type="checkbox"
            checked={planned}
            onChange={(event) => setPlanned(event.target.checked)}
            className="accent-accent size-4"
          />
          At a set time
        </label>
        {planned ? (
          <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto]">
            <label className="flex flex-col gap-1.5">
              <span className="text-sm font-medium">Starts</span>
              <input
                type="datetime-local"
                value={startText}
                required
                onChange={(event) => setStartText(event.target.value)}
                className={field}
              />
            </label>
            <label className="flex flex-col gap-1.5">
              <span className="text-sm font-medium">Length</span>
              <select
                value={length}
                onChange={(event) => setLength(Number(event.target.value))}
                className={cn(field, "bg-surface text-fg")}
              >
                {lengths.map((minutes) => (
                  <option
                    key={minutes}
                    value={minutes}
                    className="bg-surface text-fg"
                  >
                    {lengthLabel(minutes)}
                  </option>
                ))}
              </select>
            </label>
          </div>
        ) : null}
        <p className="text-fg-subtle text-caption">
          {planned
            ? "The link works at any time. After saving, add the meeting to Soroi Calendar from the list."
            : "The link works at any time. Send it, then join when you are ready."}
        </p>
        <div className="flex flex-wrap items-center gap-2">
          {meeting ? (
            <ConfirmButton
              variant="ghost"
              loading={remove.isPending}
              confirmLabel="Delete meeting"
              onConfirm={() => remove.mutate({ id: meeting.id })}
            >
              Delete
            </ConfirmButton>
          ) : null}
          <div className="ml-auto flex gap-2">
            <Button onClick={onClose}>Cancel</Button>
            <Button
              type="submit"
              variant="primary"
              loading={create.isPending || update.isPending}
            >
              Save
            </Button>
          </div>
        </div>
      </form>
    </Modal>
  );
}
