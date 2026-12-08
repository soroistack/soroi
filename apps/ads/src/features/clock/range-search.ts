import type { Range } from "~/features/clock/range";
import { RANGES } from "~/features/clock/range";

export const DEFAULT_RANGE: Range = "month";

// The range is optional in the URL, so plain links to "/" stay valid.
export function parseRange(search: Record<string, unknown>): { range?: Range } {
  const value = search.range;
  return RANGES.includes(value as Range) ? { range: value as Range } : {};
}
