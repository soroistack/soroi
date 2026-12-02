// Agents name teams, statuses and labels the way people do. This finds the row by id, key or name.
export function findByRef<T extends { id: string; name: string }>(
  items: T[],
  ref: string,
  keyOf?: (item: T) => string,
): T | undefined {
  const wanted = ref.trim().toLowerCase();
  if (!wanted) return undefined;
  return (
    items.find((item) => item.id === ref.trim()) ??
    items.find((item) => keyOf?.(item).toLowerCase() === wanted) ??
    items.find((item) => item.name.toLowerCase() === wanted)
  );
}

export const priorityNames: Record<number, string> = {
  0: "none",
  1: "urgent",
  2: "high",
  3: "medium",
  4: "low",
};

export const PRIORITY_INPUT = [
  "none",
  "urgent",
  "high",
  "medium",
  "low",
] as const;

export type PriorityName = (typeof PRIORITY_INPUT)[number];

export function priorityValue(name: PriorityName): 0 | 1 | 2 | 3 | 4 {
  return PRIORITY_INPUT.indexOf(name) as 0 | 1 | 2 | 3 | 4;
}
