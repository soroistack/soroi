import type { VisibleCalendarRow } from "~/features/calendars/components/calendar-types";
import type { EventForm } from "~/features/events/event-form";
import type { TaskDraft } from "~/features/tasks/plan";
import { useState } from "react";
import { appUrl } from "@soroi/suite/urls";
import {
  Button,
  buttonVariants,
  cn,
  ConfirmButton,
  inputClasses,
  Modal,
} from "@soroi/ui";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { MapPin, Video } from "lucide-react";
import { toast } from "sonner";
import { useCalendarList } from "~/features/calendars/components/use-calendar-list";
import { NotesView } from "~/features/events/components/NotesView";
import { RepeatFields } from "~/features/events/components/RepeatFields";
import { useCreateEvent } from "~/features/events/components/use-create-event";
import {
  fieldsOfForm,
  moveStartDate,
  moveStartTime,
} from "~/features/events/event-form";
import { joinLink } from "~/features/events/join-link";
import {
  checkText,
  hasFormatting,
  setCheck,
} from "~/features/events/notes-markdown";
import { DateField } from "~/features/fields/components/DateField";
import { TimeField } from "~/features/fields/components/TimeField";
import { PlaceField } from "~/features/places/components/PlaceField";
import { useHour12 } from "~/features/session/use-hour12";
import { KindSwitch } from "~/features/views/components/KindSwitch";
import { weekdayName } from "~/features/views/format";
import { SOROI_DOMAIN } from "~/platform/suite-domain";
import { useTRPC } from "~/platform/trpc-client";

const field = cn(inputClasses, "h-10");

// eventId is null for a new event. A new event can turn into a task with onTask, a saved single event becomes a Notes task with canMakeTask. Without edit rights on the event's calendar the form is read-only.
export function EventDialog({
  eventId,
  initial,
  calendars,
  timeZone,
  onTask,
  canMakeTask,
  onClose,
}: {
  eventId: string | null;
  initial: EventForm;
  calendars: VisibleCalendarRow[];
  timeZone: string;
  onTask?: (draft: TaskDraft) => void;
  canMakeTask?: boolean;
  onClose: () => void;
}) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const list = useCalendarList();
  const hour12 = useHour12();
  const [form, setForm] = useState(initial);
  const formatted = eventId !== null && hasFormatting(initial.notes);
  const [editsNotes, setEditsNotes] = useState(!formatted);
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
  const reload = () => {
    void queryClient.invalidateQueries({
      queryKey: trpc.events.agenda.pathKey(),
    });
    void queryClient.invalidateQueries({
      queryKey: trpc.events.series.pathKey(),
    });
  };
  const done = {
    onSuccess: () => {
      reload();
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
  const create = useCreateEvent(saved);
  const update = useMutation(trpc.events.update.mutationOptions(saved));
  const remove = useMutation(trpc.events.remove.mutationOptions(done));
  const toTask = useMutation(
    trpc.tasks.fromEvent.mutationOptions({
      ...done,
      onSuccess: () => {
        if (!list.notesActive) list.setNotesActive(true);
        done.onSuccess();
      },
    }),
  );
  const checkNote = useMutation(
    trpc.events.checkNote.mutationOptions({
      onSuccess: reload,
      onError: (error, { line, done: ticked }) => {
        setForm((current) => ({
          ...current,
          notes: setCheck(current.notes, line, !ticked),
        }));
        toast.error(error.message);
      },
    }),
  );
  const saving = create.isPending || update.isPending;

  function save() {
    const { notes, ...fields } = fieldsOfForm(form, timeZone);
    // Notes that were only ticked are saved already. Sending them again could undo another person's ticks.
    if (eventId)
      update.mutate({ eventId, ...fields, ...(editsNotes ? { notes } : {}) });
    else create.mutate({ ...fields, notes });
  }

  function check(line: number, ticked: boolean) {
    const text = checkText(form.notes, line);
    if (!eventId || text === null) return;
    set({ notes: setCheck(form.notes, line, ticked) });
    checkNote.mutate({ eventId, line, text, done: ticked });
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
            autoFocus={!readOnly && !formatted}
            required
            maxLength={200}
            className={cn(inputClasses, "h-11 text-base font-medium")}
          />
          <div className="grid grid-cols-[1fr_auto] items-end gap-2 sm:gap-3">
            <div className="flex flex-col gap-1.5">
              <label htmlFor="event-start" className="text-sm font-medium">
                Starts{" "}
                <span className="text-fg-subtle font-normal">
                  {weekdayName(form.startDate)}
                </span>
              </label>
              <DateField
                id="event-start"
                required
                value={form.startDate}
                onChange={(day) =>
                  setForm((current) => moveStartDate(current, day))
                }
              />
            </div>
            {form.allDay ? (
              <span />
            ) : (
              <TimeField
                required
                aria-label="Start time"
                hour12={hour12}
                value={form.startTime}
                onChange={(startTime) =>
                  setForm((current) => moveStartTime(current, startTime))
                }
                className="w-28 sm:w-32"
              />
            )}
            <div className="flex flex-col gap-1.5">
              <label htmlFor="event-end" className="text-sm font-medium">
                Ends{" "}
                <span className="text-fg-subtle font-normal">
                  {weekdayName(form.endDate)}
                </span>
              </label>
              <DateField
                id="event-end"
                required
                min={form.startDate}
                value={form.endDate}
                onChange={(endDate) => set({ endDate })}
              />
            </div>
            {form.allDay ? (
              <span />
            ) : (
              <TimeField
                required
                aria-label="End time"
                hour12={hour12}
                value={form.endTime}
                onChange={(endTime) => set({ endTime })}
                className="w-28 sm:w-32"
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
          <RepeatFields form={form} set={set} />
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
              <PlaceField
                id="event-place"
                value={form.location}
                timeZone={timeZone}
                onChange={(location) => set({ location })}
                onMeeting={(meeting) =>
                  setForm((current) =>
                    current.title
                      ? current
                      : { ...current, title: meeting.title },
                  )
                }
              />
              {form.location.trim() && !joinLink(form.location) ? (
                <a
                  href={appUrl(
                    "map",
                    SOROI_DOMAIN,
                    `/?q=${encodeURIComponent(form.location.trim())}`,
                  )}
                  target="_blank"
                  rel="noreferrer"
                  className={buttonVariants()}
                >
                  <MapPin />
                  Map
                </a>
              ) : null}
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
          {editsNotes ? (
            <label className="flex flex-col gap-1.5">
              <span className="text-sm font-medium">Notes</span>
              <textarea
                value={form.notes}
                maxLength={5000}
                autoFocus={formatted}
                rows={formatted ? 10 : 3}
                onChange={(event) => set({ notes: event.target.value })}
                className={cn(inputClasses, "resize-y py-2")}
              />
            </label>
          ) : (
            <div className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium">Notes</span>
                {readOnly ? null : (
                  <Button
                    size="sm"
                    variant="ghost"
                    autoFocus
                    onClick={() => setEditsNotes(true)}
                  >
                    Edit notes
                  </Button>
                )}
              </div>
              <NotesView
                notes={form.notes}
                onCheck={readOnly ? undefined : check}
              />
            </div>
          )}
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
          <div className="flex flex-wrap-reverse items-center gap-2 sm:flex-nowrap">
            {eventId ? (
              <ConfirmButton
                variant="ghost"
                className="max-sm:w-full"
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
            {eventId && canMakeTask && initial.repeat === "none" ? (
              <Button
                variant="ghost"
                className="max-sm:flex-1"
                loading={toTask.isPending}
                onClick={() => toTask.mutate({ eventId, timeZone })}
              >
                Make it a task
              </Button>
            ) : null}
            <Button
              onClick={onClose}
              className={cn("ml-auto", eventId && "max-sm:flex-1")}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              className={cn(eventId && "max-sm:w-full")}
              loading={saving}
            >
              Save
            </Button>
          </div>
        )}
      </form>
    </Modal>
  );
}
