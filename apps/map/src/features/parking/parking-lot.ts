import type { LngLat } from "@soroi/map-nav";

/** A parking lot near a destination, as the web map and the phone app show it. */
export type ParkingLot = {
  id: string;
  name: string;
  kind: string;
  fee: "yes" | "no" | "";
  capacity: number | null;
  customersOnly: boolean;
  position: LngLat;
  // Straight-line metres to the destination.
  distance: number;
};

const KIND_LABELS: Record<string, string> = {
  surface: "Open lot",
  "multi-storey": "Parking garage",
  underground: "Underground",
  street_side: "Street side",
  lane: "On street",
  rooftop: "Rooftop",
};

/** The lot's name, or its kind when it has none. */
export function parkingTitle(lot: ParkingLot): string {
  return lot.name || (KIND_LABELS[lot.kind] ?? "Parking");
}

/** One line about a lot: its kind (when the title is not already the kind), fee and size. */
export function parkingDetails(lot: ParkingLot): string {
  const parts = lot.name ? [KIND_LABELS[lot.kind] ?? "Parking"] : [];
  if (lot.fee === "yes") parts.push("paid");
  if (lot.fee === "no") parts.push("free");
  if (lot.capacity) parts.push(`${lot.capacity} spaces`);
  if (lot.customersOnly) parts.push("customers only");
  return parts.join(" · ");
}

/** Minutes on foot, from the straight distance with a detour allowance. */
export function walkMinutes(metres: number): number {
  return Math.max(1, Math.round((metres * 1.3) / 80));
}
