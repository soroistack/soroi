import type { PostgresKind } from "~/features/app-databases/components/PostgresChoice";
import type { RepoChoice } from "~/features/apps/components/RepoPicker";
import type {
  ProjectSize,
  SetupProjectInput,
} from "~/features/projects/projects";
import type { LaunchOptions } from "~/features/projects/server/service";
import { DEFAULT_APP_PORT } from "~/features/apps/apps";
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
  // Shared needs an app: the database belongs to it. Without one the database is dedicated.
  databaseKind: PostgresKind;
  domainOn: boolean;
  // "buy": Orbit buys the domain first. "own": the person owns it and sets the nameservers.
  domainMode: "buy" | "own";
  domain: string;
  storageOn: boolean;
  storageGb: string;
  // "Deploy from a repo": an app on the new server, deployed on every push.
  appOn: boolean;
  app: RepoChoice;
  appPort: string;
}

export const INITIAL_LAUNCH_FORM: LaunchFormState = {
  name: "",
  size: "small",
  database: true,
  databaseKind: "shared",
  domainOn: false,
  domainMode: "buy",
  domain: "",
  storageOn: false,
  storageGb: String(STORAGE_SIZES_GB[1]),
  appOn: false,
  app: { connectionId: "", repo: "", branch: "" },
  appPort: String(DEFAULT_APP_PORT),
};

// Start values from the URL, e.g. a landing page prompt when the assistant is off.
export function prefilledLaunchForm(prefill: {
  name?: string;
  database?: boolean;
  domain?: string;
}): LaunchFormState {
  return {
    ...INITIAL_LAUNCH_FORM,
    name: prefill.name ?? INITIAL_LAUNCH_FORM.name,
    database: prefill.database ?? INITIAL_LAUNCH_FORM.database,
    domainOn: Boolean(prefill.domain),
    domain: prefill.domain ?? INITIAL_LAUNCH_FORM.domain,
  };
}

export type LaunchFormErrors = Partial<
  Record<"name" | "domain" | "app" | "appPort", string>
>;

export function validateLaunchForm(state: LaunchFormState): LaunchFormErrors {
  const errors: LaunchFormErrors = {};
  const name = setupProjectInput.shape.name.safeParse(state.name);
  if (!name.success) errors.name = name.error.issues[0]?.message;
  if (state.domainOn) {
    const domain = zoneNameSchema.safeParse(state.domain);
    if (!domain.success) errors.domain = domain.error.issues[0]?.message;
  }
  if (state.appOn) {
    if (!state.app.connectionId || !state.app.repo || !state.app.branch) {
      errors.app = "Pick a repository and a branch.";
    }
    const port = Number(state.appPort);
    if (!Number.isInteger(port) || port < 1 || port > 65_535) {
      errors.appPort = "Use a port from 1 to 65535.";
    }
  }
  return errors;
}

export function databaseKindOf(state: LaunchFormState): PostgresKind {
  return state.appOn ? state.databaseKind : "dedicated";
}

export function toSetupInput(
  state: LaunchFormState,
  location: string,
): SetupProjectInput {
  return {
    name: state.name.trim(),
    size: state.size,
    location: findLocation(location)?.code,
    database: state.database ? databaseKindOf(state) : "none",
    domain: state.domainOn ? state.domain.trim() : undefined,
    buyDomain: state.domainOn && state.domainMode === "buy",
    storageGb: state.storageOn ? Number(state.storageGb) : undefined,
    app: state.appOn
      ? { ...state.app, port: Number(state.appPort) }
      : undefined,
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
  // note replaces the price, e.g. for a domain priced once a year in the review.
  const lines: { label: string; monthlyCents: number | null; note?: string }[] =
    [
      {
        label: server
          ? `${PROJECT_SIZES[state.size].label} server with backups`
          : `${PROJECT_SIZES[state.size].label} server`,
        monthlyCents: server?.monthlyCents ?? null,
      },
    ];
  if (state.database) {
    lines.push(
      databaseKindOf(state) === "shared"
        ? { label: "Postgres on the server", monthlyCents: 0 }
        : {
            label: "Dedicated Postgres database",
            monthlyCents: location.database?.monthlyCents ?? null,
          },
    );
  }
  if (state.storageOn) {
    lines.push({
      label: `Extra disk, ${state.storageGb} GB`,
      monthlyCents: disk?.monthlyCents ?? null,
    });
  }
  if (state.domainOn) {
    lines.push(
      state.domainMode === "buy"
        ? { label: "Domain, first year", monthlyCents: 0, note: "In review" }
        : { label: "Domain", monthlyCents: 0 },
    );
  }
  if (state.appOn) lines.push({ label: "App deploys", monthlyCents: 0 });
  return {
    lines,
    available: lines.every((line) => line.monthlyCents !== null),
    monthlyCents: lines.reduce(
      (sum, line) => sum + (line.monthlyCents ?? 0),
      0,
    ),
  };
}
