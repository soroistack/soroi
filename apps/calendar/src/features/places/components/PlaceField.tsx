import type { inferRouterOutputs } from "@trpc/server";
import type { AppRouter } from "~/platform/root-router";
import { useRef, useState } from "react";
import { cn, inputClasses } from "@soroi/ui";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { MapPin, Video } from "lucide-react";
import { useHour12 } from "~/features/session/use-hour12";
import { keyIn } from "~/features/views/days";
import { dayLabel, timeLabel } from "~/features/views/format";
import { useTRPC } from "~/platform/trpc-client";

type Suggestions = inferRouterOutputs<AppRouter>["places"]["suggest"];
type Meeting = Suggestions["meetings"][number];
type Option =
  | { kind: "meeting"; key: string; meeting: Meeting }
  | { kind: "place"; key: string; label: string; address: string };

const DEBOUNCE_MS = 250;

// The Place of an event. While the person types it offers their Soroi Meet meetings and places from
// Soroi Map. Any other text stays as typed.
export function PlaceField({
  id,
  value,
  timeZone,
  onChange,
  onMeeting,
}: {
  id: string;
  value: string;
  timeZone: string;
  onChange: (place: string) => void;
  onMeeting: (meeting: Meeting) => void;
}) {
  const trpc = useTRPC();
  const hour12 = useHour12();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState(value);
  const [active, setActive] = useState(0);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const { data } = useQuery({
    ...trpc.places.suggest.queryOptions({ query }),
    enabled: open,
    staleTime: 60_000,
    placeholderData: keepPreviousData,
  });

  const options: Option[] = [
    ...(data?.meetings ?? []).map((meeting) => ({
      kind: "meeting" as const,
      key: meeting.link,
      meeting,
    })),
    ...(data?.places ?? []).map((place) => ({
      kind: "place" as const,
      key: place.id,
      label: place.name,
      address: place.address,
    })),
  ];
  const shown = open && options.length > 0;

  const type = (text: string) => {
    onChange(text);
    setOpen(true);
    setActive(0);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setQuery(text), DEBOUNCE_MS);
  };

  const pick = (option: Option) => {
    if (option.kind === "meeting") {
      onChange(option.meeting.link);
      onMeeting(option.meeting);
    } else {
      onChange(
        option.address && !option.address.startsWith(option.label)
          ? `${option.label}, ${option.address}`
          : option.address || option.label,
      );
    }
    setOpen(false);
  };

  const when = (date: Date) =>
    `${dayLabel(keyIn(date, timeZone), "EEE d MMM")}, ${timeLabel(date, timeZone, hour12)}`;

  return (
    <div
      className="relative min-w-0 flex-1"
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
      }}
    >
      <input
        id={id}
        role="combobox"
        aria-expanded={shown}
        aria-controls={`${id}-options`}
        aria-autocomplete="list"
        autoComplete="off"
        value={value}
        maxLength={200}
        onChange={(event) => type(event.target.value)}
        onFocus={() => setOpen(true)}
        onKeyDown={(event) => {
          if (!shown) return;
          if (event.key === "ArrowDown" || event.key === "ArrowUp") {
            event.preventDefault();
            const step = event.key === "ArrowDown" ? 1 : -1;
            setActive((active + step + options.length) % options.length);
          } else if (event.key === "Enter") {
            event.preventDefault();
            pick(options[Math.min(active, options.length - 1)]!);
          } else if (event.key === "Escape") {
            event.stopPropagation();
            setOpen(false);
          }
        }}
        placeholder="An address, a Soroi Meet meeting or a link"
        className={cn(inputClasses, "h-10")}
      />
      {shown ? (
        <div
          id={`${id}-options`}
          role="listbox"
          onMouseDown={(event) => event.preventDefault()}
          className="bg-raised shadow-menu rounded-panel absolute top-full right-0 left-0 z-20 mt-1 flex max-h-72 flex-col overflow-y-auto p-1"
        >
          {options.map((option, index) => (
            <button
              key={option.key}
              type="button"
              role="option"
              aria-selected={index === active}
              onMouseEnter={() => setActive(index)}
              onClick={() => pick(option)}
              className={cn(
                "rounded-chip flex cursor-pointer items-start gap-2.5 px-2.5 py-2 text-left",
                index === active && "bg-surface",
              )}
            >
              {option.kind === "meeting" ? (
                <>
                  <Video className="text-accent mt-0.5 size-4 shrink-0" />
                  <span className="flex min-w-0 flex-col">
                    <span className="truncate text-sm font-medium">
                      {option.meeting.title}
                    </span>
                    <span className="text-fg-subtle text-caption truncate">
                      Soroi Meet ·{" "}
                      {option.meeting.startsAt
                        ? when(option.meeting.startsAt)
                        : option.meeting.link.replace(/^https?:\/\//, "")}
                    </span>
                  </span>
                </>
              ) : (
                <>
                  <MapPin className="text-fg-muted mt-0.5 size-4 shrink-0" />
                  <span className="flex min-w-0 flex-col">
                    <span className="truncate text-sm font-medium">
                      {option.label}
                    </span>
                    <span className="text-fg-subtle text-caption truncate">
                      {option.address || "Soroi Map"}
                    </span>
                  </span>
                </>
              )}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
