import { useState } from "react";
import { cn } from "@soroi/ui";
import { BusFront } from "lucide-react";
import { BusMarks } from "~/features/landing/components/BusMarks";
import { DemoMap } from "~/features/landing/components/DemoMap";
import { RouteLine } from "~/features/landing/components/RouteLine";
import { linePath, mapViews } from "~/features/landing/demo-map";
import { demoTrips, leavingAt } from "~/features/landing/demo-trips";
import { RouteOption } from "~/features/map/components/RouteOption";

const { free, jammed, jam } = demoTrips.garden;
const around = jammed[0]!;
const throughJam = jammed.at(-1)!;
// Lines that drive on Pirita tee.
const LINES = ["1", "8", "49"];

const says = [
  "Pirita tee moves",
  "One slow bus is not a jam",
  "Two slow buses make a jam. The route turns off.",
  "Three slow buses. The route stays away.",
];

export function BusesDemo() {
  const [held, setHeld] = useState<string[]>([]);
  const jammedNow = held.length > 1;
  const options = jammedNow ? [around, throughJam] : [free, around];
  const toggle = (line: string) =>
    setHeld((old) =>
      old.includes(line) ? old.filter((l) => l !== line) : [...old, line],
    );

  return (
    <div className="map-demo">
      <DemoMap views={mapViews.buses}>
        {(view) => (
          <>
            <RouteLine
              d={linePath(view, around.coordinates)}
              hidden={!jammedNow}
            />
            <RouteLine
              d={linePath(view, free.coordinates)}
              hidden={jammedNow}
            />
            <path
              d={linePath(view, jam)}
              className="map-jam"
              data-hidden={!jammedNow || undefined}
            />
            <BusMarks
              view={view}
              street={jam}
              lines={LINES}
              held={held}
              onToggle={toggle}
            />
          </>
        )}
      </DemoMap>
      <div className="map-card map-demo-card">
        <p aria-live="polite" className="text-fg text-sm font-semibold">
          {says[held.length]}
        </p>
        <div className="grid grid-cols-3 gap-2">
          {LINES.map((line) => {
            const slow = held.includes(line);
            return (
              <button
                key={line}
                type="button"
                aria-pressed={slow}
                aria-label={`Hold up bus ${line}`}
                onClick={() => toggle(line)}
                className={cn(
                  "flex h-14 cursor-pointer flex-col items-center justify-center rounded-xl text-xs transition-colors duration-150",
                  slow
                    ? "bg-danger/15 text-danger hover:bg-danger/20"
                    : "bg-raised text-fg-muted hover:text-fg",
                )}
              >
                <span className="flex items-center gap-1.5 text-sm font-semibold">
                  <BusFront className="size-4" />
                  {line}
                </span>
                {slow ? "Held up" : "On the move"}
              </button>
            );
          })}
        </div>
        <div inert className="flex flex-col gap-2">
          {options.map((route, index) => (
            <RouteOption
              key={index}
              route={leavingAt(route)}
              selected={index === 0}
              fastest={index === 0}
              walk={null}
              onSelect={() => undefined}
            />
          ))}
        </div>
      </div>
    </div>
  );
}
