import type { EventForm } from "~/features/events/event-form";
import type { Repeat } from "~/features/events/repeat";
import type { DayKey } from "~/features/views/days";
import { useState } from "react";
import { Button } from "@soroi/ui";
import { useSuspenseQuery } from "@tanstack/react-query";
import { Link, useLoaderData, useRouteContext } from "@tanstack/react-router";
import { ArrowLeft, Cake, Plus } from "lucide-react";
import { hueStyle } from "~/features/calendars/calendar-colors";
import { useCalendarList } from "~/features/calendars/components/use-calendar-list";
import { BirthdayDialog } from "~/features/events/components/BirthdayDialog";
import { EventDialog } from "~/features/events/components/EventDialog";
import { SeriesRow } from "~/features/events/components/SeriesRow";
import { formOfEvent, newEventForm } from "~/features/events/event-form";
import { ageOn } from "~/features/events/kind";
import {
  birthdayLabel,
  nextLabel,
  ruleLabel,
} from "~/features/events/series-label";
import { keyOfUtc } from "~/features/views/days";
import { useTRPC } from "~/platform/trpc-client";

const SECTIONS: { repeat: Repeat; title: string }[] = [
  { repeat: "yearly", title: "Every year" },
  { repeat: "monthly", title: "Every month" },
  { repeat: "weekly", title: "Every week" },
  { repeat: "daily", title: "Every day" },
];

// Every repeating event of the person's list in one place, with the next time each comes back.
export function RepeatingPage() {
  const trpc = useTRPC();
  const { session } = useRouteContext({ from: "/_app" });
  const { today } = useLoaderData({ from: "/_app/repeating" });
  const timeZone = session.timeZone;
  const { data } = useSuspenseQuery(
    trpc.events.series.queryOptions({ timeZone }),
  );
  const list = useCalendarList();
  const [dialog, setDialog] = useState<
    | { eventId: string | null; form: EventForm }
    | {
        birthday: {
          eventId: string | null;
          calendarId: string;
          name: string;
          date: DayKey;
          yearKnown: boolean;
          readOnly: boolean;
        };
      }
    | null
  >(null);
  const byId = new Map(list.calendars.map((row) => [row.id, row]));
  const ownCalendar = list.listed.find(
    (row) => row.role === "owner" && !row.feed,
  )!;
  const ended = data.filter((row) => row.next === null);
  const birthdays = data.filter(
    (row) => row.kind === "birthday" && row.next !== null,
  );

  function openNew(repeat: Repeat) {
    const form = newEventForm({
      calendarId: ownCalendar.id,
      day: today,
      minutes: repeat === "yearly" ? null : 9 * 60,
    });
    setDialog({ eventId: null, form: { ...form, repeat } });
  }

  function openBirthday(row: (typeof data)[number] | null) {
    setDialog({
      birthday: row
        ? {
            eventId: row.id,
            calendarId: row.calendarId,
            name: row.title,
            date: keyOfUtc(row.seriesStart),
            yearKnown: row.birthYearKnown,
            readOnly:
              byId.get(row.calendarId)?.role === "view" ||
              byId.get(row.calendarId)?.feed === true,
          }
        : {
            eventId: null,
            calendarId: ownCalendar.id,
            name: "",
            date: today,
            yearKnown: false,
            readOnly: false,
          },
    });
  }

  function rows(series: typeof data) {
    return series.map((row) => {
      const calendar = byId.get(row.calendarId);
      return (
        <SeriesRow
          key={row.id}
          title={row.title}
          rule={
            row.kind === "birthday"
              ? birthdayLabel(
                  row.seriesStart,
                  row.next &&
                    ageOn(row.seriesStart, row.next, row.birthYearKnown),
                )
              : ruleLabel(row, timeZone, session.timeFormat === "12h")
          }
          next={
            row.next &&
            nextLabel(
              row.next,
              row.allDay,
              timeZone,
              today,
              session.timeFormat === "12h",
            )
          }
          calendarName={calendar?.name ?? ""}
          hue={hueStyle(calendar?.color ?? "sky")}
          onOpen={() =>
            row.kind === "birthday"
              ? openBirthday(row)
              : setDialog({ eventId: row.id, form: formOfEvent(row, timeZone) })
          }
        />
      );
    });
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="border-line flex flex-wrap items-center gap-2 border-b px-3 py-2.5 sm:px-4">
        <Link
          to="/"
          aria-label="Back to the calendar"
          className="text-fg-muted hover:bg-raised hover:text-fg rounded-control grid size-8 place-items-center"
        >
          <ArrowLeft className="size-4" />
        </Link>
        <h1 className="font-display min-w-0 flex-1 truncate text-base font-medium tracking-tight sm:text-lg">
          Repeating events
        </h1>
        <Button variant="primary" size="sm" onClick={() => openNew("weekly")}>
          <Plus />
          New repeating event
        </Button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto flex max-w-3xl flex-col gap-8 px-3 py-6 sm:px-6">
          <section className="flex flex-col gap-2">
            <div className="flex items-center gap-2 px-3">
              <h2 className="text-fg-subtle text-caption flex-1 font-medium tracking-wide uppercase">
                Birthdays
              </h2>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => openBirthday(null)}
              >
                <Cake />
                Add birthday
              </Button>
            </div>
            {birthdays.length > 0 ? (
              <ul className="flex flex-col">{rows(birthdays)}</ul>
            ) : (
              <p className="text-fg-subtle px-3 text-sm">
                No birthdays yet. Add one with a name and a date.
              </p>
            )}
          </section>
          {SECTIONS.map((section) => {
            const series = data.filter(
              (row) =>
                row.kind === "event" &&
                row.repeat === section.repeat &&
                row.next !== null,
            );
            if (series.length === 0) return null;
            return (
              <section key={section.repeat} className="flex flex-col gap-2">
                <h2 className="text-fg-subtle text-caption px-3 font-medium tracking-wide uppercase">
                  {section.title}
                </h2>
                <ul className="flex flex-col">{rows(series)}</ul>
              </section>
            );
          })}
          {ended.length > 0 ? (
            <section className="flex flex-col gap-2 opacity-70">
              <h2 className="text-fg-subtle text-caption px-3 font-medium tracking-wide uppercase">
                Ended
              </h2>
              <ul className="flex flex-col">{rows(ended)}</ul>
            </section>
          ) : null}
        </div>
      </div>
      {dialog && "birthday" in dialog ? (
        <BirthdayDialog
          key={dialog.birthday.eventId ?? "new"}
          eventId={dialog.birthday.eventId}
          calendarId={dialog.birthday.calendarId}
          initialName={dialog.birthday.name}
          initialDate={dialog.birthday.date}
          initialYearKnown={dialog.birthday.yearKnown}
          readOnly={dialog.birthday.readOnly}
          onClose={() => setDialog(null)}
        />
      ) : null}
      {dialog && "form" in dialog ? (
        <EventDialog
          key={dialog.eventId ?? "new"}
          eventId={dialog.eventId}
          initial={dialog.form}
          calendars={list.calendars}
          timeZone={timeZone}
          onClose={() => setDialog(null)}
        />
      ) : null}
    </div>
  );
}
