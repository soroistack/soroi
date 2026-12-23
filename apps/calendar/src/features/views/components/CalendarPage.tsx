import type { EventForm } from "~/features/events/event-form";
import type { NotesTask, TaskDraft } from "~/features/tasks/plan";
import type { DayKey, PointedSlot, View } from "~/features/views/days";
import type { ShownEvent } from "~/features/views/layout";
import { useEffect, useRef, useState } from "react";
import { Modal } from "@soroi/ui";
import { useSuspenseQuery } from "@tanstack/react-query";
import {
  useLoaderData,
  useNavigate,
  useRouteContext,
  useSearch,
} from "@tanstack/react-router";
import { hueStyle } from "~/features/calendars/calendar-colors";
import { CalendarList } from "~/features/calendars/components/CalendarList";
import { useCalendarList } from "~/features/calendars/components/use-calendar-list";
import { BirthdayDialog } from "~/features/events/components/BirthdayDialog";
import { EventDialog } from "~/features/events/components/EventDialog";
import {
  formOfEvent,
  newEventForm,
  prefilledEventForm,
} from "~/features/events/event-form";
import { ageOn } from "~/features/events/kind";
import { useSideArea } from "~/features/shell/components/use-side-area";
import { NewTaskDialog } from "~/features/tasks/components/NewTaskDialog";
import { TaskDialog } from "~/features/tasks/components/TaskDialog";
import { MonthGrid } from "~/features/views/components/MonthGrid";
import { TimeGrid } from "~/features/views/components/TimeGrid";
import { Toolbar } from "~/features/views/components/Toolbar";
import { dayList, keyOfUtc, step, viewDays } from "~/features/views/days";
import { viewTitle } from "~/features/views/format";
import { useTRPC } from "~/platform/trpc-client";

type Dialog =
  | { eventId: string | null; form: EventForm }
  | { task: NotesTask }
  | { newTask: TaskDraft }
  | {
      birthday: {
        eventId: string;
        calendarId: string;
        name: string;
        date: DayKey;
        yearKnown: boolean;
        readOnly: boolean;
      };
    }
  | { calendars: true }
  | null;

const shortcutViews: Record<string, View> = { d: "day", w: "week", m: "month" };

export function CalendarPage() {
  const trpc = useTRPC();
  const navigate = useNavigate({ from: "/" });
  const { session } = useRouteContext({ from: "/_app" });
  const { today, now: loadedAt } = useLoaderData({ from: "/_app/" });
  const search = useSearch({ from: "/_app/" });
  const timeZone = session.timeZone;
  const view = search.view ?? "week";
  const side = useSideArea();
  const anchor = search.date ?? today;
  const range = viewDays(view, anchor);
  const days = dayList(range.start, range.end);
  // Polls once a minute, so events added in the desktop or phone app show without a reload.
  const { data } = useSuspenseQuery({
    ...trpc.events.agenda.queryOptions({
      start: range.start,
      end: range.end,
      timeZone,
    }),
    refetchInterval: 60_000,
  });
  const list = useCalendarList();
  const [now, setNow] = useState(loadedAt);

  const shown = new Map(
    list.listed.filter((row) => row.active).map((row) => [row.id, row]),
  );
  const events = data.occurrences
    .filter((row) => shown.has(row.calendarId))
    .map((row) => {
      const age =
        row.kind === "birthday"
          ? ageOn(row.seriesStart, row.start, row.birthYearKnown)
          : null;
      return age ? { ...row, title: `${row.title} (${age})` } : row;
    });
  // Open tasks past their due day, and open tasks without a date, show on today until someone ticks them off.
  const lateIds = new Set(data.overdue.map((task) => task.pageId));
  const tasks = list.notesActive
    ? [
        ...data.overdue.map((task) => ({
          ...task,
          lateSince: task.when.date,
          when: {
            ...task.when,
            date: data.today,
            time: null,
            endDate: null,
            endTime: null,
          },
        })),
        ...data.tasks.filter((task) => !lateIds.has(task.pageId)),
        ...data.undated.map((task) => ({
          ...task,
          done: false,
          undated: true as const,
          when: {
            date: data.today,
            time: null,
            endDate: null,
            endTime: null,
            remind: null,
          },
        })),
      ]
    : [];
  const holidays = list.holidays.active ? data.holidays : [];
  const hueOf = (calendarId: string) =>
    hueStyle(shown.get(calendarId)?.color ?? "sky");
  // New events go to the person's first own calendar that is shown.
  const defaultCalendar =
    list.listed.find(
      (row) => row.role === "owner" && !row.feed && row.active,
    ) ?? list.listed.find((row) => row.role === "owner" && !row.feed)!;

  const [dialog, setDialog] = useState<Dialog>(null);
  const pointed = useRef<PointedSlot | null>(null);
  const touch = useRef<{ x: number; y: number } | null>(null);
  // A link with a new event opens the dialog filled in. The Modal portals into document.body,
  // so it opens after the first render, not in the server render.
  useEffect(() => {
    if (!search.start || !search.end) return;
    setDialog({
      eventId: null,
      form: prefilledEventForm(
        {
          calendarId: defaultCalendar.id,
          title: search.title ?? "",
          start: new Date(search.start),
          end: new Date(search.end),
          place: search.place ?? "",
        },
        timeZone,
      ),
    });
    // Only the link the page opened with. Later search changes are view changes.
  }, []);

  // Drops the new-event fields from the address, so a reload does not open the dialog again.
  function closeDialog() {
    setDialog(null);
    if (search.start || search.title || search.place) {
      void navigate({
        search: ({ view, date }) => ({ view, date }),
        replace: true,
      });
    }
  }

  function go(next: { view?: View; date?: DayKey }) {
    void navigate({ search: (current) => ({ ...current, ...next }) });
  }
  function openNew(day: DayKey, minutes: number | null) {
    setDialog({
      eventId: null,
      form: newEventForm({ calendarId: defaultCalendar.id, day, minutes }),
    });
  }
  // C and N open the new event at the spot under the pointer. Off the grid it is 09:00 on the shown day.
  function openAtPointer() {
    const slot = pointed.current;
    const day = slot ? days[slot.dayIndex] : undefined;
    if (slot && day) openNew(day, slot.minutes);
    else openNew(anchor, 9 * 60);
  }
  // The other kind keeps the title, the day and the time that are filled in.
  function switchToEvent(draft: TaskDraft) {
    const [hours, mins] = draft.time.split(":").map(Number);
    const form = newEventForm({
      calendarId: defaultCalendar.id,
      day: draft.date,
      minutes: draft.time ? hours! * 60 + mins! : null,
    });
    setDialog({ eventId: null, form: { ...form, title: draft.title } });
  }
  function openEvent(event: ShownEvent) {
    const row = data.occurrences.find((item) => item.id === event.id);
    if (!row) return;
    if (row.kind === "birthday") {
      const home = list.calendars.find((item) => item.id === row.calendarId);
      setDialog({
        birthday: {
          eventId: row.id,
          calendarId: row.calendarId,
          name: row.title,
          date: keyOfUtc(row.seriesStart),
          yearKnown: row.birthYearKnown,
          readOnly: home?.role === "view" || home?.feed === true,
        },
      });
    } else {
      setDialog({ eventId: row.id, form: formOfEvent(row, timeZone) });
    }
  }

  // The red line for the current time moves once a minute.
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(timer);
  }, []);

  // Keyboard shortcuts need a window listener. They stay quiet while a dialog or a field has focus.
  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (dialog || event.metaKey || event.ctrlKey || event.altKey) return;
      const target = event.target as HTMLElement;
      if (
        target.closest(
          "input, textarea, select, [contenteditable], [role=dialog]",
        )
      )
        return;
      const key = event.key.toLowerCase();
      if (key === "t") go({ date: today });
      else if (key === "c" || key === "n") openAtPointer();
      else if (shortcutViews[key]) go({ view: shortcutViews[key] });
      else if (key === "r") void navigate({ to: "/repeating" });
      else if (key === "arrowleft" || key === "j")
        go({ date: step(view, anchor, -1) });
      else if (key === "arrowright" || key === "k")
        go({ date: step(view, anchor, 1) });
      else return;
      event.preventDefault();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const viewProps = {
    days,
    today,
    timeZone,
    events,
    tasks,
    holidays,
    hueOf,
    onOpen: openEvent,
    // A late task opens with its real due day, not the day it shows on.
    onOpenTask: (task: NotesTask) =>
      setDialog({
        task: data.overdue.find((item) => item.pageId === task.pageId) ?? task,
      }),
    onNew: openNew,
    onShowDay: (day: DayKey) => go({ view: "day", date: day }),
    onPoint: (slot: PointedSlot | null) => {
      pointed.current = slot;
    },
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <Toolbar
        title={viewTitle(view, range.start, range.end, anchor)}
        view={view}
        onToday={() => go({ date: today })}
        onStep={(direction) => go({ date: step(view, anchor, direction) })}
        onView={(next) => go({ view: next })}
        onNew={() => openNew(view === "day" ? anchor : today, 9 * 60)}
        onCalendars={() => setDialog({ calendars: true })}
        sideHidden={side.hidden}
        onSide={side.toggle}
      />
      <div
        className="bg-canvas flex min-h-0 flex-1 flex-col"
        onTouchStart={(event) => {
          const finger = event.touches[0];
          touch.current =
            event.touches.length === 1 && finger
              ? { x: finger.clientX, y: finger.clientY }
              : null;
        }}
        onTouchEnd={(event) => {
          const start = touch.current;
          const finger = event.changedTouches[0];
          touch.current = null;
          if (!start || !finger) return;
          const dx = finger.clientX - start.x;
          const dy = finger.clientY - start.y;
          // A sideways swipe pages the view. Mostly vertical moves are scrolls.
          if (Math.abs(dx) > 60 && Math.abs(dx) > 2 * Math.abs(dy))
            go({ date: step(view, anchor, dx < 0 ? 1 : -1) });
        }}
      >
        {view === "month" ? (
          <MonthGrid {...viewProps} month={anchor.slice(0, 7)} />
        ) : (
          <TimeGrid {...viewProps} now={now} />
        )}
      </div>
      {dialog && "form" in dialog ? (
        <EventDialog
          key={dialog.eventId ?? "new"}
          eventId={dialog.eventId}
          initial={dialog.form}
          calendars={list.calendars}
          timeZone={timeZone}
          onTask={
            dialog.eventId || session.workspaces.length === 0
              ? undefined
              : (draft) => setDialog({ newTask: draft })
          }
          canMakeTask={session.workspaces.length > 0}
          onClose={closeDialog}
        />
      ) : null}
      {dialog && "newTask" in dialog ? (
        <NewTaskDialog
          initial={dialog.newTask}
          onEvent={switchToEvent}
          onClose={closeDialog}
        />
      ) : null}
      {dialog && "birthday" in dialog ? (
        <BirthdayDialog
          key={dialog.birthday.eventId}
          eventId={dialog.birthday.eventId}
          calendarId={dialog.birthday.calendarId}
          initialName={dialog.birthday.name}
          initialDate={dialog.birthday.date}
          initialYearKnown={dialog.birthday.yearKnown}
          readOnly={dialog.birthday.readOnly}
          onClose={closeDialog}
        />
      ) : null}
      {dialog && "task" in dialog ? (
        <TaskDialog
          key={dialog.task.pageId}
          task={dialog.task}
          calendarId={
            list.calendars.find((row) => row.role === "owner" && !row.feed)?.id
          }
          timeZone={timeZone}
          onClose={closeDialog}
        />
      ) : null}
      {dialog && "calendars" in dialog ? (
        <Modal title="Calendars" onClose={closeDialog}>
          <CalendarList />
        </Modal>
      ) : null}
    </div>
  );
}
