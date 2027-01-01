import type { DirectionsMode } from "~/features/map/map-url";
import { cn } from "@soroi/ui";
import { Bike, BusFront, Car, Footprints } from "lucide-react";

const MODES = {
  car: { label: "Car", Icon: Car },
  transit: { label: "Transit", Icon: BusFront },
  bike: { label: "Bike", Icon: Bike },
  foot: { label: "Walk", Icon: Footprints },
};

export function ModeTabs<Mode extends DirectionsMode>({
  modes,
  value,
  onChange,
}: {
  modes: readonly Mode[];
  value: Mode;
  onChange: (mode: Mode) => void;
}) {
  return (
    <div className="bg-raised flex gap-1 rounded-xl p-1" role="tablist">
      {modes.map((mode) => {
        const { label, Icon } = MODES[mode];
        return (
          <button
            key={mode}
            type="button"
            role="tab"
            aria-selected={value === mode}
            onClick={() => onChange(mode)}
            className={cn(
              "flex h-8 flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-lg text-sm font-medium transition-colors",
              value === mode
                ? "bg-surface text-fg shadow-sm"
                : "text-fg-muted hover:text-fg",
            )}
          >
            <Icon className="size-4" />
            {label}
          </button>
        );
      })}
    </div>
  );
}
