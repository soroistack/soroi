import type { MeetingSummary } from "~/features/meetings/server/service";
import { useState } from "react";
import { cn, inputClasses } from "@soroi/ui";
import { CalendarDay } from "~/features/landing/components/CalendarDay";
import { MeetingRow } from "~/features/meetings/components/MeetingRow";
import { meetingTitle } from "~/features/meetings/meeting-input";
import { LENGTHS, lengthLabel } from "~/features/meetings/meeting-length";
import { useZone } from "~/features/session/components/use-zone";
import { fromLocalInput } from "~/features/time/format";

const FIRST_START = "2027-01-10T18:00";
const field = cn(inputClasses, "h-11 text-base");
const nothing = () => undefined;

export function PlanDemo() {
  const zone = useZone();
  const [title, setTitle] = useState("The roof");
  const [startText, setStartText] = useState(FIRST_START);
  const [length, setLength] = useState(45);
  const startsAt =
    fromLocalInput(startText, zone) ?? fromLocalInput(FIRST_START, zone)!;
  const endsAt = new Date(startsAt.getTime() + length * 60_000);
  const item: MeetingSummary = {
    id: "roof",
    code: "kat-usev-hmm",
    title,
    startsAt,
    endsAt,
    lastJoinedAt: null,
    createdAt: startsAt,
    createdByName: "Mari Tamm",
    inCall: 0,
    hasSummary: false,
  };
  return (
    <div className="flex flex-col gap-3">
      <div className="meet-plan-form rounded-panel bg-canvas grid gap-4 p-4 sm:p-5">
        <label className="flex min-w-0 flex-col gap-1.5">
          <span className="text-sm font-medium">Title</span>
          <input
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            maxLength={120}
            className={field}
          />
        </label>
        <label className="flex min-w-0 flex-col gap-1.5">
          <span className="text-sm font-medium">Starts</span>
          <input
            type="datetime-local"
            value={startText}
            onChange={(event) => setStartText(event.target.value)}
            className={field}
          />
        </label>
        <label className="flex min-w-0 flex-col gap-1.5">
          <span className="text-sm font-medium">Length</span>
          <select
            value={length}
            onChange={(event) => setLength(Number(event.target.value))}
            className={cn(field, "bg-surface text-fg")}
          >
            {LENGTHS.map((minutes) => (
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
      <div inert className="flex flex-col gap-3">
        <ul className="meet-row rounded-panel bg-canvas">
          <MeetingRow item={item} onEdit={nothing} />
        </ul>
        <CalendarDay
          title={meetingTitle(item)}
          startsAt={startsAt}
          endsAt={endsAt}
          zone={zone}
        />
      </div>
    </div>
  );
}
