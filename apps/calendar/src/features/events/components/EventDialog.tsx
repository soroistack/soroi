import type { VisibleCalendarRow } from "~/features/calendars/components/calendar-types";
import type { EventForm } from "~/features/events/event-form";
import type { Repeat } from "~/features/events/repeat";
import type { TaskDraft } from "~/features/tasks/plan";
import { useState } from "react";
import {
  Button,
  buttonVariants,
  cn,
  ConfirmButton,
  inputClasses,
  Modal,
} from "@soroi/ui";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Video } from "lucide-react";
import { toast } from "sonner";
import { useCalendarList } from "~/features/calendars/components/use-calendar-list";
import { fieldsOfForm, moveStartDate } from "~/features/events/event-form";
import { joinLink } from "~/features/events/join-link";
import { REPEATS, repeatLabels } from "~/features/events/repeat";
import { KindSwitch } from "~/features/views/components/KindSwitch";
import { weekdayName } from "~/features/views/format";
import { useTRPC } from "~/platform/trpc-client";

const field = cn(inputClasses, "h-10");

// eventId is null for a new event. A new event can turn into a task with onTask. Without edit rights on the event's calendar the form is read-only.
export function EventDialog({
  eventId,
  initial,
  calendars,
  timeZone,
  onTask,
  onClose,
}: {
  eventId: string | null;
  initial: EventForm;
  calendars: VisibleCalendarRow[];
  timeZone: string;
  onTask?: (draft: TaskDraft) => void;
  onClose: () => void;
}) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const list = useCalendarList();
  const [form, setForm] = useState(initial);
  const writable = calendars.filter(
    (row) => row.role !== "view" && !row.feed && row.listed,
  );
  const home = calendars.find((row) => row.id === initial.calendarId);
  const readOnly =
    eventId !== null && (home?.role === "view" || home?.feed === true);
  const set = (changes: Partial<EventForm>) =>
    setForm((current) => ({ ...current, ...changes }));

  // A saved event goes to a hidden calendar too. Showing that calendar keeps the event in view.
  const showTarget = () => {
    const target = calendars.find((row) => row.id === form.calendarId);
    if (target && !target.active) list.toggle(target.id, true);
  };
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
  const saved = {
    ...done,
    onSuccess: () => {
      showTarget();
      done.onSuccess();
    },
  };
  const create = useMutation(trpc.events.create.mutationOptions(saved));
  const update = useMutation(trpc.events.update.mutationOptions(saved));
  const remove = useMutation(trpc.events.remove.mutationOptions(done));
  const saving = create.isPending || update.isPending;

  function save() {
    const fields = fieldsOfForm(form, timeZone);
    if (eventId) update.mutate({ eventId, ...fields });
    else create.mutate(fields);
  }

  return (
    <Modal
      title={eventId ? (readOnly ? form.title : "Edit event") : "New event"}
      onClose={onClose}
    >
      <form
        className="flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          save();
        }}
      >
        {onTask ? (
          <KindSwitch
            kind="event"
            onKind={(kind) =>
              kind === "task"
                ? onTask({
                    title: form.title,
                    date: form.startDate,
                    time: form.allDay ? "" : form.startTime,
                  })
                : undefined
            }
          />
        ) : null}
        <fieldset disabled={readOnly} className="flex min-w-0 flex-col gap-4">
          <input
            value={form.title}
            onChange={(event) => set({ title: event.target.value })}
            placeholder="Title"
            aria-label="Title"
            autoFocus={!readOnly}
            required
            maxLength={200}
            className={cn(inputClasses, "h-11 text-base font-medium")}
          />
          <div className="grid grid-cols-[1fr_auto] items-end gap-x-3 gap-y-3">
            <label className="flex flex-col gap-1.5">
              <span className="text-sm font-medium">
                Starts{" "}
                <span className="text-fg-subtle font-normal">
                  {weekdayName(form.startDate)}
                </span>
              </span>
              <input
                type="date"
                required
                value={form.startDate}
                onChange={(event) =>
                  setForm((current) =>
                    moveStartDate(current, event.target.value),
                  )
                }
                className={field}
              />
            </label>
            {form.allDay ? (
              <span />
            ) : (
              <input
                type="time"
                required
                aria-label="Start time"
                value={form.startTime}
                onChange={(event) => set({ startTime: event.target.value })}
                className={cn(field, "w-32")}
              />
            )}
            <label className="flex flex-col gap-1.5">
              <span className="text-sm font-medium">
                Ends{" "}
                <span className="text-fg-subtle font-normal">
                  {weekdayName(form.endDate)}
                </span>
              </span>
              <input
                type="date"
                required
                min={form.startDate}
                value={form.endDate}
                onChange={(event) => set({ endDate: event.target.value })}
                className={field}
              />
            </label>
            {form.allDay ? (
              <span />
            ) : (
              <input
                type="time"
                required
                aria-label="End time"
                value={form.endTime}
                onChange={(event) => set({ endTime: event.target.value })}
                className={cn(field, "w-32")}
              />
            )}
          </div>
          <label className="flex w-fit cursor-pointer items-center gap-2.5 text-sm">
            <input
              type="checkbox"
              checked={form.allDay}
              onChange={(event) => set({ allDay: event.target.checked })}
              className="accent-accent size-4"
            />
            Any time
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="flex flex-col gap-1.5">
              <span className="text-sm font-medium">Repeat</span>
              <select
                value={form.repeat}
                onChange={(event) =>
                  set({ repeat: event.target.value as Repeat })
                }
                className={cn(field, "cursor-pointer")}
              >
                {REPEATS.map((repeat) => (
                  <option key={repeat} value={repeat}>
                    {repeatLabels[repeat]}
                  </option>
                ))}
              </select>
            </label>
            {form.repeat === "none" ? null : (
              <label className="flex flex-col gap-1.5">
                <span className="text-sm font-medium">Until (optional)</span>
                <input
                  type="date"
                  min={form.startDate}
                  value={form.repeatUntil}
                  onChange={(event) => set({ repeatUntil: event.target.value })}
                  className={field}
                />
              </label>
            )}
          </div>
          {readOnly ? null : (
            <label className="flex flex-col gap-1.5">
              <span className="text-sm font-medium">Calendar</span>
              <select
                value={form.calendarId}
                onChange={(event) => set({ calendarId: event.target.value })}
                className={cn(field, "cursor-pointer")}
              >
                {writable.map((calendar) => (
                  <option key={calendar.id} value={calendar.id}>
                    {calendar.role === "owner"
                      ? calendar.name
                      : `${calendar.name} (${calendar.ownerName})`}
                  </option>
                ))}
              </select>
            </label>
          )}
          <div className="flex flex-col gap-1.5">
            <label htmlFor="event-place" className="text-sm font-medium">
              Place
            </label>
            <div className="flex gap-2">
              <input
                id="event-place"
                value={form.location}
                maxLength={200}
                onChange={(event) => set({ location: event.target.value })}
                placeholder="An address or a meeting link"
                className={cn(field, "min-w-0 flex-1")}
              />
              {joinLink(form.location) ? (
                <a
                  href={joinLink(form.location)!}
                  target="_blank"
                  rel="noreferrer"
                  className={buttonVariants({ variant: "primary" })}
                >
                  <Video />
                  Join
                </a>
              ) : null}
            </div>
          </div>
          <label className="flex flex-col gap-1.5">
            <span className="text-sm font-medium">Notes</span>
            <textarea
              value={form.notes}
              maxLength={5000}
              rows={3}
              onChange={(event) => set({ notes: event.target.value })}
              className={cn(inputClasses, "resize-y py-2")}
            />
          </label>
        </fieldset>
        {eventId && form.repeat !== "none" && !readOnly ? (
          <p className="text-fg-subtle text-caption">
            This event repeats. Changes apply to every time it comes back.
          </p>
        ) : null}
        {readOnly ? (
          <p className="text-fg-subtle text-caption">
            {home
              ? `${home.name} belongs to ${home.ownerName}. You can see its events, not change them.`
              : null}
          </p>
        ) : (
          <div className="flex items-center gap-2">
            {eventId ? (
              <ConfirmButton
                variant="ghost"
                loading={remove.isPending}
                confirmLabel={
                  form.repeat === "none"
                    ? "Delete event"
                    : "Delete every repeat"
                }
                onConfirm={() => remove.mutate({ eventId })}
              >
                Delete
              </ConfirmButton>
            ) : null}
            <Button onClick={onClose} className="ml-auto">
              Cancel
            </Button>
            <Button type="submit" variant="primary" loading={saving}>
              Save
            </Button>
          </div>
        )}
      </form>
    </Modal>
  );
}
