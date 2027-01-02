import type { VisibleCalendarRow } from "~/features/calendars/components/calendar-types";
import { useState } from "react";
import { cn } from "@soroi/ui";
import { useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { FileUp, Plus, Repeat, Settings2, X } from "lucide-react";
import { hueStyle, NOTES_HUE } from "~/features/calendars/calendar-colors";
import { AddCalendarDialog } from "~/features/calendars/components/AddCalendarDialog";
import { CalendarRow } from "~/features/calendars/components/CalendarRow";
import { CalendarSettingsDialog } from "~/features/calendars/components/CalendarSettingsDialog";
import { NewCalendarDialog } from "~/features/calendars/components/NewCalendarDialog";
import { SectionHeading } from "~/features/calendars/components/SectionHeading";
import { useCalendarList } from "~/features/calendars/components/use-calendar-list";
import { HolidaysDialog } from "~/features/holidays/components/HolidaysDialog";
import { HOLIDAY_HUE } from "~/features/holidays/holiday";
import { useTRPC } from "~/platform/trpc-client";

const iconButton =
  "rounded-chip text-fg-subtle hover:bg-raised hover:text-fg grid size-7 shrink-0 cursor-pointer place-items-center [&_svg]:size-4";

const pageLink =
  "text-fg-muted hover:bg-raised/70 hover:text-fg rounded-control flex items-center gap-2.5 px-2 py-1.5 text-sm";

export function CalendarList() {
  const list = useCalendarList();
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  // The dialogs load their lists on hover or touch of the button, so they open filled.
  const preloadSharing = (calendarId: string) =>
    void queryClient.prefetchQuery(
      trpc.calendars.sharing.queryOptions({ calendarId }),
    );
  const preloadCountries = () =>
    void queryClient.prefetchQuery(
      trpc.calendars.holidayCountries.queryOptions(),
    );
  const [dialog, setDialog] = useState<
    | { kind: "new" }
    | { kind: "add" }
    | { kind: "settings"; calendar: VisibleCalendarRow }
    | { kind: "holidays" }
    | null
  >(null);
  const own = list.calendars.filter((row) => row.role === "owner");
  const others = list.listed.filter((row) => row.role !== "owner");
  const available = list.calendars.filter((row) => !row.listed);

  return (
    <div className="flex flex-col gap-5">
      <section className="flex flex-col gap-1">
        <SectionHeading
          title="My calendars"
          action={
            <button
              type="button"
              aria-label="New calendar"
              onClick={() => setDialog({ kind: "new" })}
              className={iconButton}
            >
              <Plus />
            </button>
          }
        />
        <ul className="flex flex-col">
          {own.map((calendar) => (
            <CalendarRow
              key={calendar.id}
              name={calendar.name}
              detail={sharedLabel(calendar)}
              hue={hueStyle(calendar.color)}
              active={calendar.active}
              onToggle={(active) => list.toggle(calendar.id, active)}
              action={
                <button
                  type="button"
                  aria-label={`Settings and sharing of ${calendar.name}`}
                  onPointerEnter={() => preloadSharing(calendar.id)}
                  onPointerDown={() => preloadSharing(calendar.id)}
                  onFocus={() => preloadSharing(calendar.id)}
                  onClick={() => setDialog({ kind: "settings", calendar })}
                  className={iconButton}
                >
                  <Settings2 />
                </button>
              }
            />
          ))}
        </ul>
      </section>
      <section className="flex flex-col gap-1">
        <SectionHeading
          title="Other calendars"
          action={
            <button
              type="button"
              aria-label="Add a calendar"
              onClick={() => setDialog({ kind: "add" })}
              className={iconButton}
            >
              <Plus />
            </button>
          }
        />
        <ul className="flex flex-col">
          {others.map((calendar) => (
            <CalendarRow
              key={calendar.id}
              name={calendar.name}
              detail={
                calendar.role === "edit"
                  ? `${calendar.ownerName} · you can change it`
                  : calendar.ownerName
              }
              hue={hueStyle(calendar.color)}
              active={calendar.active}
              onToggle={(active) => list.toggle(calendar.id, active)}
              action={
                <button
                  type="button"
                  aria-label={`Remove ${calendar.name} from my list`}
                  onClick={() => list.remove(calendar.id)}
                  className={cn(
                    iconButton,
                    "opacity-0 group-hover:opacity-100 focus-visible:opacity-100",
                  )}
                >
                  <X />
                </button>
              }
            />
          ))}
          <CalendarRow
            name="Notes"
            detail="Pages with a date in Soroi Notes"
            hue={NOTES_HUE}
            active={list.notesActive}
            onToggle={list.setNotesActive}
          />
          <CalendarRow
            name="Holidays"
            detail={list.holidays.countryName ?? "Choose a country"}
            hue={HOLIDAY_HUE}
            active={list.holidays.country !== null && list.holidays.active}
            onToggle={(active) =>
              list.holidays.country
                ? list.setHolidaysActive(active)
                : setDialog({ kind: "holidays" })
            }
            action={
              <button
                type="button"
                aria-label="Choose the country of the holidays"
                onPointerEnter={preloadCountries}
                onPointerDown={preloadCountries}
                onFocus={preloadCountries}
                onClick={() => setDialog({ kind: "holidays" })}
                className={iconButton}
              >
                <Settings2 />
              </button>
            }
          />
        </ul>
        {available.length > 0 ? (
          <button
            type="button"
            onClick={() => setDialog({ kind: "add" })}
            className="text-fg-subtle hover:text-fg text-caption cursor-pointer self-start pl-2"
          >
            {available.length === 1
              ? "1 more calendar to add"
              : `${available.length} more calendars to add`}
          </button>
        ) : null}
      </section>
      <div className="flex flex-col">
        <Link
          to="/repeating"
          className={pageLink}
          activeProps={{ className: "bg-raised text-fg" }}
        >
          <Repeat className="size-4 shrink-0" />
          Repeating events and birthdays
        </Link>
        <Link
          to="/import"
          className={pageLink}
          activeProps={{ className: "bg-raised text-fg" }}
        >
          <FileUp className="size-4 shrink-0" />
          Import events
        </Link>
      </div>
      {dialog?.kind === "new" ? (
        <NewCalendarDialog onClose={() => setDialog(null)} />
      ) : null}
      {dialog?.kind === "add" ? (
        <AddCalendarDialog
          available={available}
          onAdd={(id) => {
            list.add(id);
            if (available.length <= 1) setDialog(null);
          }}
          onClose={() => setDialog(null)}
        />
      ) : null}
      {dialog?.kind === "holidays" ? (
        <HolidaysDialog
          country={list.holidays.country}
          onSave={list.setHolidayCountry}
          onClose={() => setDialog(null)}
        />
      ) : null}
      {dialog?.kind === "settings" ? (
        <CalendarSettingsDialog
          calendar={dialog.calendar}
          onClose={() => setDialog(null)}
        />
      ) : null}
    </div>
  );
}

function sharedLabel(calendar: VisibleCalendarRow) {
  if (calendar.feedError) return calendar.feedError;
  if (calendar.feed) return "From a link";
  if (calendar.sharedWith === 1) return "Shared with 1 person";
  if (calendar.sharedWith > 1)
    return `Shared with ${calendar.sharedWith} people`;
  return "Only you";
}
