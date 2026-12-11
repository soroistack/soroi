import type { DatabaseSize } from "~/features/databases/databases";
import {
  DATABASE_SIZE_NAMES,
  DATABASE_SIZES,
} from "~/features/databases/databases";

// CPU and memory of each preset's server type. The public page has no workspace to ask the
// provider with. database-plans.test.ts checks them against the server type catalog.
export const SIZE_SPECS: Record<
  DatabaseSize,
  { cores: number; memoryGb: number }
> = {
  small: { cores: 2, memoryGb: 4 },
  medium: { cores: 4, memoryGb: 8 },
  large: { cores: 8, memoryGb: 16 },
  xlarge: { cores: 16, memoryGb: 32 },
};

export function databasePlans(
  prices: { sizes: { name: DatabaseSize; monthlyCents: number }[] } | null,
) {
  return DATABASE_SIZE_NAMES.map((name) => ({
    name,
    ...SIZE_SPECS[name],
    diskGb: DATABASE_SIZES[name].volumeGb,
    monthlyCents:
      prices?.sizes.find((size) => size.name === name)?.monthlyCents ?? null,
  }));
}

export type DatabasePlan = ReturnType<typeof databasePlans>[number];
