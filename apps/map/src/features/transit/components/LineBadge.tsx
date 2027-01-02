import type { RideLeg } from "~/features/transit/trip";
import { BusFront, Ship, TrainFront, TramFront } from "lucide-react";
import { VEHICLES } from "~/features/transit/vehicles";

const ICONS = {
  bus: BusFront,
  tram: TramFront,
  train: TrainFront,
  ferry: Ship,
};

export function LineBadge({ leg }: { leg: RideLeg }) {
  const Icon = ICONS[leg.vehicle];
  const { label, color } = VEHICLES[leg.vehicle];
  return (
    <span
      title={label}
      style={{ backgroundColor: color }}
      className="inline-flex max-w-32 items-center gap-1 rounded-md px-1.5 py-0.5 text-xs font-semibold text-white"
    >
      <Icon aria-label={label} className="size-3.5 shrink-0" />
      <span className="truncate">{leg.name}</span>
    </span>
  );
}
