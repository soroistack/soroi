import type { TravelMode } from "@soroi/map-nav";
import { cn } from "@soroi/ui";
import { Bike, Car, Footprints } from "lucide-react";

const MODES = [
  { mode: "car", label: "Car", Icon: Car },
  { mode: "bike", label: "Bike", Icon: Bike },
  { mode: "foot", label: "Walk", Icon: Footprints },
] as const;

export function ModeTabs({
  value,
  onChange,
}: {
  value: TravelMode;
  onChange: (mode: TravelMode) => void;
}) {
  return (
    <div className="bg-raised flex gap-1 rounded-xl p-1" role="tablist">
      {MODES.map(({ mode, label, Icon }) => (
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
      ))}
    </div>
  );
}
