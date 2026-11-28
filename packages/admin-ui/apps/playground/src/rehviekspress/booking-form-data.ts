import type { Slot } from "@kaarel/admin-ui";

export type RimSize = "kuni-16" | "17" | "18" | "19";

export const rimSizes: { value: RimSize; label: string; priceCents: number }[] = [
  { value: "kuni-16", label: "Kuni 16″", priceCents: 4900 },
  { value: "17", label: "17″", priceCents: 5900 },
  { value: "18", label: "18″", priceCents: 6900 },
  { value: "19", label: "19″ ja suurem", priceCents: 8900 },
];

export const extraServices = [
  { id: "storage", label: "Hoiustamine", detail: "Hooaeg, 4 rehvi", priceCents: 5000 },
  { id: "tireDisposal", label: "Vanade rehvide utiliseerimine", detail: "Rehvi kohta", priceCents: 300 },
  { id: "batteryTest", label: "Aku test", detail: "Tasuta", priceCents: 0 },
  { id: "windshieldFluid", label: "Klaasipesuvedelik", detail: "4 l", priceCents: 800 },
] as const;

// Slots for one day. States follow the admin's check_day rules.
export const daySlots: Slot[] = [
  { value: "09:00", label: "09:00", state: "past" },
  { value: "10:00", label: "10:00", state: "taken" },
  { value: "11:00", label: "11:00", state: "taken" },
  { value: "12:00", label: "12:00", detail: "12 min sõitu", state: "tight" },
  { value: "13:00", label: "13:00", state: "free" },
  { value: "14:00", label: "14:00", state: "free" },
  { value: "15:00", label: "15:00", state: "taken" },
  { value: "16:00", label: "16:00", detail: "8 min sõitu", state: "tight" },
  { value: "17:00", label: "17:00", state: "free" },
  { value: "18:00", label: "18:00", state: "free" },
  { value: "19:00", label: "19:00", state: "closed" },
  { value: "20:00", label: "20:00", state: "closed" },
];

export const slotLabels = {
  free: "Vaba",
  tight: "Napp, sõiduaeg alla 30 min",
  taken: "Hõivatud",
  closed: "Suletud",
  past: "Möödas",
};
