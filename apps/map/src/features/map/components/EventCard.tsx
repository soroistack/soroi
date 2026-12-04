import type { RoadEvent } from "~/features/traffic/road-event";
import { X } from "lucide-react";

const SOURCES = {
  tarktee: "Transpordiamet, Tark Tee",
  tallinn: "Tallinna linn",
};

export function EventCard({
  event,
  onClose,
}: {
  event: RoadEvent;
  onClose: () => void;
}) {
  const until = event.until
    ? new Date(event.until).toLocaleDateString("et-EE")
    : null;
  return (
    <div className="flex flex-col gap-2 p-4">
      <div className="flex items-start gap-3">
        <h2 className="text-fg min-w-0 flex-1 text-base leading-snug font-semibold">
          {event.title}
        </h2>
        <button
          type="button"
          title="Close"
          onClick={onClose}
          className="text-fg-muted hover:bg-raised flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-lg"
        >
          <X className="size-4" />
        </button>
      </div>
      {event.kmh ? (
        <p className="text-fg text-sm">Speed limit {event.kmh} km/h</p>
      ) : null}
      {event.detail ? (
        <p className="text-fg-muted line-clamp-6 text-sm">{event.detail}</p>
      ) : null}
      <p className="text-fg-subtle text-xs">
        {until ? `Until ${until} · ` : ""}
        {SOURCES[event.source]}
      </p>
    </div>
  );
}
