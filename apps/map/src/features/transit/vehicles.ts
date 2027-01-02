import type { Vehicle } from "~/features/transit/trip";

export const VEHICLES: Record<Vehicle, { label: string; color: string }> = {
  bus: { label: "Bus", color: "#1b7f55" },
  tram: { label: "Tram", color: "#7a4bb0" },
  train: { label: "Train", color: "#c2571a" },
  ferry: { label: "Ferry", color: "#1f6fb2" },
};
