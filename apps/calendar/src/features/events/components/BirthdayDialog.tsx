import type { DayKey } from "~/features/views/days";
import { useState } from "react";
import { Button, cn, ConfirmButton, inputClasses, Modal } from "@soroi/ui";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useCreateEvent } from "~/features/events/components/use-create-event";
import { BIRTHDAY_BASE_YEAR } from "~/features/events/kind";
import { addDays, utcOfKey } from "~/features/views/days";
import { useTRPC } from "~/platform/trpc-client";

const field = cn(inputClasses, "h-10");

const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

const pad = (n: number) => String(n).padStart(2, "0");
const daysIn = (year: number, month: number) =>
  new Date(Date.UTC(year, month, 0)).getUTCDate();

// A birthday has only a name and a day of the year. The year of birth is optional and gives the age.
// eventId is null for a new birthday. readOnly is for calendars the person can only see.
export function BirthdayDialog({
  eventId,
  calendarId,
  initialName,
  initialDate,
  initialYearKnown,
  readOnly = false,
  onClose,
}: {
  eventId: string | null;
  calendarId: string;
  initialName: string;
  initialDate: DayKey;
  initialYearKnown: boolean;
  readOnly?: boolean;
  onClose: () => void;
}) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const [name, setName] = useState(initialName);
  const [day, setDay] = useState(Number(initialDate.slice(8, 10)));
  const [month, setMonth] = useState(Number(initialDate.slice(5, 7)));
  const [year, setYear] = useState(
    initialYearKnown ? initialDate.slice(0, 4) : "",
  );
  const [showYear, setShowYear] = useState(initialYearKnown);
  const yearKnown = showYear && /^\d{4}$/.test(year);
  const storedYear = yearKnown ? Number(year) : BIRTHDAY_BASE_YEAR;
  const dayFits = day <= daysIn(storedYear, month);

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
  const create = useCreateEvent(done);
  const update = useMutation(trpc.events.update.mutationOptions(done));
  const remove = useMutation(trpc.events.remove.mutationOptions(done));

  function save() {
    const date = `${storedYear}-${pad(month)}-${pad(day)}`;
    const fields = {
      calendarId,
      kind: "birthday" as const,
      birthYearKnown: yearKnown,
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
          <div className="grid grid-cols-[5rem_1fr] gap-3">
            <label className="flex flex-col gap-1.5">
              <span className="text-sm font-medium">Day</span>
              <select
                value={day}
                onChange={(event) => setDay(Number(event.target.value))}
                className={cn(field, "cursor-pointer")}
              >
                {Array.from({ length: 31 }, (_, index) => index + 1).map(
                  (value) => (
                    <option key={value} value={value}>
                      {value}
                    </option>
                  ),
                )}
              </select>
            </label>
            <label className="flex flex-col gap-1.5">
              <span className="text-sm font-medium">Month</span>
              <select
                value={month}
                onChange={(event) => setMonth(Number(event.target.value))}
                className={cn(field, "cursor-pointer")}
              >
                {MONTHS.map((label, index) => (
                  <option key={label} value={index + 1}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
          </div>
          {showYear ? (
            <div className="flex items-end gap-3">
              <label className="flex flex-1 flex-col gap-1.5">
                <span className="text-sm font-medium">Year of birth</span>
                <input
                  inputMode="numeric"
                  value={year}
                  placeholder="1990"
                  maxLength={4}
                  onChange={(event) =>
                    setYear(event.target.value.replace(/\D/g, ""))
                  }
                  className={field}
                />
              </label>
              {readOnly ? null : (
                <Button
                  variant="ghost"
                  onClick={() => {
                    setShowYear(false);
                    setYear("");
                  }}
                >
                  Remove year
                </Button>
              )}
            </div>
          ) : readOnly ? null : (
            <button
              type="button"
              onClick={() => setShowYear(true)}
              className="text-fg-muted hover:text-fg w-fit cursor-pointer text-sm"
            >
              + Add year of birth
            </button>
          )}
          {dayFits ? null : (
            <p className="text-danger text-caption">
              {MONTHS[month - 1]} has no day {day}
              {yearKnown ? ` in ${year}` : ""}.
            </p>
          )}
        </fieldset>
        {readOnly ? null : (
          <div className="flex flex-wrap-reverse items-center gap-2 sm:flex-nowrap">
            {eventId ? (
              <ConfirmButton
                variant="ghost"
                className="max-sm:w-full"
                loading={remove.isPending}
                confirmLabel="Delete birthday"
                onConfirm={() => remove.mutate({ eventId })}
              >
                Delete
              </ConfirmButton>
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
              disabled={!dayFits}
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
