import { useRef } from "react";
import {
  buttonVariants,
  cn,
  ImportPanel,
  inputClasses,
  PageHeader,
} from "@soroi/ui";
import { useQueryClient } from "@tanstack/react-query";
import { Link, useRouteContext } from "@tanstack/react-router";
import { useCalendarList } from "~/features/calendars/components/use-calendar-list";
import { IMPORT_BATCH, MAX_FILE_BYTES } from "~/features/import/import-input";
import { planEvents } from "~/features/import/plan-events";
import { readIcs } from "~/features/import/read-ics";
import { trpcClient } from "~/platform/trpc-client";

export function ImportPage() {
  const queryClient = useQueryClient();
  const { session } = useRouteContext({ from: "/_app" });
  const { calendars } = useCalendarList();
  const writable = calendars.filter((row) => row.role !== "view" && !row.feed);
  const target = useRef<HTMLSelectElement>(null);

  async function read(files: File[]) {
    const [file] = files;
    if (!file) throw new Error("Choose an .ics file.");
    if (file.name.toLowerCase().endsWith(".zip"))
      throw new Error("Unpack the zip first and choose an .ics file in it.");
    if (file.size > MAX_FILE_BYTES)
      throw new Error("The file is larger than 20 MB.");
    const ics = readIcs(await file.text(), session.timeZone);
    const known = await trpcClient.import.known.mutate({
      calendarId: target.current!.value,
      importIds: [
        ...new Set(
          ics.events.flatMap(({ uid, fields }) => [uid, fields.importId]),
        ),
      ],
    });
    const plan = planEvents(ics, known);
    const series = plan.events.filter(
      (event) => event.repeat !== "none",
    ).length;
    return {
      counts: [
        { count: plan.created, one: "new event", other: "new events" },
        {
          count: plan.updated,
          one: "event to update from the file",
          other: "events to update from the file",
        },
        {
          count: series,
          one: "of them repeats",
          other: "of them repeat",
        },
      ],
      notes: ics.notes,
      skipped: plan.skipped,
      total: plan.events.length,
      run: (onProgress: (done: number) => void) =>
        run(plan.events, target.current!.value, onProgress).finally(() =>
          queryClient.invalidateQueries(),
        ),
    };
  }

  return (
    <div className="min-h-0 flex-1 overflow-y-auto">
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-8 px-4 py-6 sm:px-10 sm:py-10">
        <PageHeader
          title="Import events"
          description="Bring a calendar from another app as an .ics file. You see what comes in before anything is saved."
        />
        <label className="flex max-w-xs flex-col gap-1.5">
          <span className="text-sm font-medium">Import into</span>
          <select
            ref={target}
            className={cn(inputClasses, "h-9 cursor-pointer")}
          >
            {writable.map((row) => (
              <option key={row.id} value={row.id}>
                {row.role === "owner"
                  ? row.name
                  : `${row.name} (${row.ownerName})`}
              </option>
            ))}
          </select>
        </label>
        <ImportPanel
          accept=".ics,.ical,.ifb,.icalendar,text/calendar"
          hint="One .ics file up to 20 MB."
          read={read}
          finished={
            <Link to="/" className={buttonVariants({ variant: "primary" })}>
              Open calendar
            </Link>
          }
        />
        <dl className="grid max-w-prose gap-5 text-sm">
          <div>
            <dt className="font-medium">From Google Calendar</dt>
            <dd className="text-fg-muted">
              On a computer, open Settings, Import and export, Export. Unpack
              the zip. It has one .ics file for each calendar.
            </dd>
          </div>
          <div>
            <dt className="font-medium">From Apple Calendar</dt>
            <dd className="text-fg-muted">
              On a Mac, select a calendar, then File, Export, Export.
            </dd>
          </div>
          <div>
            <dt className="font-medium">A second import</dt>
            <dd className="text-fg-muted">
              Events that came in before are updated, not doubled. Events you
              changed here stay as they are.
            </dd>
          </div>
        </dl>
      </div>
    </div>
  );
}

async function run(
  events: ReturnType<typeof planEvents>["events"],
  calendarId: string,
  onProgress: (done: number) => void,
) {
  const failed = [];
  for (let at = 0; at < events.length; at += IMPORT_BATCH) {
    const batch = events.slice(at, at + IMPORT_BATCH);
    const left = await trpcClient.import.run.mutate({
      calendarId,
      events: batch,
    });
    for (const id of left)
      failed.push({
        name: batch.find((event) => event.importId === id)!.title,
        reason: "changed here during the import",
      });
    onProgress(at + batch.length);
  }
  return failed;
}
