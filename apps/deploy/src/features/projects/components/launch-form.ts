import type {
  ProjectSize,
  SetupProjectInput,
} from "~/features/projects/projects";
import type { LaunchOptions } from "~/features/projects/server/service";
import { zoneNameSchema } from "~/features/dns/dns";
import { findLocation } from "~/features/locations/locations";
import {
  PROJECT_SIZES,
  setupProjectInput,
  STORAGE_SIZES_GB,
} from "~/features/projects/projects";

// The "Set up a project" screen's own state. Toggles keep their text when switched off.
export interface LaunchFormState {
  name: string;
  size: ProjectSize;
  database: boolean;
  domainOn: boolean;
  domain: string;
  storageOn: boolean;
  storageGb: string;
}

export const INITIAL_LAUNCH_FORM: LaunchFormState = {
  name: "",
  size: "small",
  database: true,
  domainOn: false,
  domain: "",
  storageOn: false,
  storageGb: String(STORAGE_SIZES_GB[1]),
};

export type LaunchFormErrors = Partial<Record<"name" | "domain", string>>;

export function validateLaunchForm(state: LaunchFormState): LaunchFormErrors {
  const errors: LaunchFormErrors = {};
  const name = setupProjectInput.shape.name.safeParse(state.name);
  if (!name.success) errors.name = name.error.issues[0]?.message;
  if (state.domainOn) {
    const domain = zoneNameSchema.safeParse(state.domain);
    if (!domain.success) errors.domain = domain.error.issues[0]?.message;
  }
  return errors;
}

export function toSetupInput(
  state: LaunchFormState,
  location: string,
): SetupProjectInput {
  return {
    name: state.name.trim(),
    size: state.size,
    location: findLocation(location)?.code,
    database: state.database,
    domain: state.domainOn ? state.domain.trim() : undefined,
    storageGb: state.storageOn ? Number(state.storageGb) : undefined,
  };
}

// The price lines before planning, from the same quotes the plan uses.
export function launchPriceLines(
  state: LaunchFormState,
  location: LaunchOptions["locations"][number],
) {
  const server = location.sizes.find(
    (entry) => entry.size === state.size,
  )?.server;
  const disk = location.storage.find(
    (entry) => String(entry.sizeGb) === state.storageGb,
  );
  const lines: { label: string; monthlyCents: number | null }[] = [
    {
      label: server
        ? `${PROJECT_SIZES[state.size].label} server with backups`
        : `${PROJECT_SIZES[state.size].label} server`,
      monthlyCents: server?.monthlyCents ?? null,
    },
  ];
  if (state.database) {
    lines.push({
      label: "Postgres database",
      monthlyCents: location.database?.monthlyCents ?? null,
    });
  }
  if (state.storageOn) {
    lines.push({
      label: `Extra disk, ${state.storageGb} GB`,
      monthlyCents: disk?.monthlyCents ?? null,
    });
  }
  if (state.domainOn) lines.push({ label: "Domain", monthlyCents: 0 });
  return {
    lines,
    available: lines.every((line) => line.monthlyCents !== null),
    monthlyCents: lines.reduce(
      (sum, line) => sum + (line.monthlyCents ?? 0),
      0,
    ),
  };
}
