import type { DayKey } from "~/features/views/days";
import { useState } from "react";
import { Button, cn, ConfirmButton, inputClasses, Modal } from "@soroi/ui";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { addDays, utcOfKey } from "~/features/views/days";
import { useTRPC } from "~/platform/trpc-client";

const field = cn(inputClasses, "h-10");

// A birthday has only a name and a date. It is a whole day that comes back every year.
// eventId is null for a new birthday. readOnly is for calendars the person can only see.
export function BirthdayDialog({
  eventId,
  calendarId,
  initialName,
  initialDate,
  readOnly = false,
  onClose,
}: {
  eventId: string | null;
  calendarId: string;
  initialName: string;
  initialDate: DayKey;
  readOnly?: boolean;
  onClose: () => void;
}) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const [name, setName] = useState(initialName);
  const [date, setDate] = useState(initialDate);

  const done = {
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: trpc.events.agenda.pathKey(),
      });
      void queryClient.invalidateQueries({
        queryKey: trpc.events.series.pathKey(),
      });
      onClose();
    },
    onError: (error: { message: string }) => toast.error(error.message),
  };
  const create = useMutation(trpc.events.create.mutationOptions(done));
  const update = useMutation(trpc.events.update.mutationOptions(done));
  const remove = useMutation(trpc.events.remove.mutationOptions(done));

  function save() {
    const fields = {
      calendarId,
      kind: "birthday" as const,
      title: name,
      startsAt: utcOfKey(date),
      endsAt: utcOfKey(addDays(date, 1)),
      allDay: true,
      repeat: "yearly" as const,
      repeatUntil: null,
      location: "",
      notes: "",
    };
    if (eventId) update.mutate({ eventId, ...fields });
    else create.mutate(fields);
  }

  return (
    <Modal
      title={readOnly ? name : eventId ? "Birthday" : "New birthday"}
      onClose={onClose}
    >
      <form
        className="flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          save();
        }}
      >
        <fieldset disabled={readOnly} className="flex flex-col gap-4">
          <label className="flex flex-col gap-1.5">
            <span className="text-sm font-medium">Name</span>
            <input
              value={name}
              required
              autoFocus={!readOnly}
              maxLength={200}
              onChange={(event) => setName(event.target.value)}
              className={field}
            />
          </label>
          <label className="flex flex-col gap-1.5">
            <span className="text-sm font-medium">Date</span>
            <input
              type="date"
              required
              value={date}
              onChange={(event) => setDate(event.target.value)}
              className={field}
            />
          </label>
          <p className="text-fg-subtle text-caption">
            With the year of birth, the calendar shows the age.
          </p>
        </fieldset>
        {readOnly ? null : (
          <div className="flex items-center gap-2">
            {eventId ? (
              <ConfirmButton
                variant="ghost"
                loading={remove.isPending}
                confirmLabel="Delete birthday"
                onConfirm={() => remove.mutate({ eventId })}
              >
                Delete
              </ConfirmButton>
            ) : null}
            <Button onClick={onClose} className="ml-auto">
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              loading={create.isPending || update.isPending}
            >
              Save
            </Button>
          </div>
        )}
      </form>
    </Modal>
  );
}
