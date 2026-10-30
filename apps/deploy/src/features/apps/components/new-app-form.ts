import type { z } from "zod/v4";
import type { PostgresKind } from "~/features/app-databases/components/PostgresChoice";
import type { createAppInput } from "~/features/apps/apps";
import type { RepoChoice } from "~/features/apps/components/RepoPicker";
import type { SetupProjectInput } from "~/features/projects/projects";
import {
  appNameSchema,
  DEFAULT_APP_PORT,
  domainNameSchema,
  imageRefSchema,
} from "~/features/apps/apps";
import { zoneNameSchema } from "~/features/dns/dns";
import { setupProjectInput } from "~/features/projects/projects";

// The server choice that launches a new small app server with the app, in one plan.
export const NEW_SERVER = "new";

export interface NewAppState {
  name: string;
  source: "git" | "image";
  git: RepoChoice;
  image: string;
  server: string;
  port: string;
  domain: string;
  postgres: boolean;
  // Shared: a free database on the server's Postgres. Dedicated: a managed database server.
  postgresKind: PostgresKind;
}

export function initialNewApp(input: {
  serverId?: string;
  appServerIds: readonly string[];
  // An app to copy, e.g. when moving it to a new server.
  from?: {
    name: string;
    git: {
      connectionId: string;
      repo: string | null;
      branch: string | null;
    } | null;
    port: number;
  };
}): NewAppState {
  const server =
    input.serverId && input.appServerIds.includes(input.serverId)
      ? input.serverId
      : input.from
        ? NEW_SERVER
        : (input.appServerIds[0] ?? NEW_SERVER);
  const git = input.from?.git;
  return {
    name: input.from ? `${input.from.name}-2`.slice(0, 40) : "",
    source: input.from && !git ? "image" : "git",
    git: {
      connectionId: git?.connectionId ?? "",
      repo: git?.repo ?? "",
      branch: git?.branch ?? "",
    },
    image: "",
    server,
    port: String(input.from?.port ?? DEFAULT_APP_PORT),
    domain: "",
    postgres: false,
    postgresKind: "shared",
  };
}

export type NewAppErrors = Partial<
  Record<
    "name" | "repo" | "image" | "server" | "port" | "domain" | "postgres",
    string
  >
>;

function firstIssue(result: { success: boolean; error?: z.ZodError }) {
  return result.success ? undefined : result.error?.issues[0]?.message;
}

export function validateNewApp(state: NewAppState): NewAppErrors {
  const errors: NewAppErrors = {};
  const put = (key: keyof NewAppErrors, message: string | undefined) => {
    if (message !== undefined && errors[key] === undefined) {
      errors[key] = message;
    }
  };
  const newServer = state.server === NEW_SERVER;
  put("name", firstIssue(appNameSchema.safeParse(state.name)));
  // A new server is named after the app, and server names are shorter.
  if (newServer) {
    put("name", firstIssue(setupProjectInput.shape.name.safeParse(state.name)));
  }
  if (state.source === "git") {
    if (!state.git.connectionId || !state.git.repo || !state.git.branch) {
      put("repo", "Pick a repository and a branch.");
    }
  } else {
    if (newServer) {
      put(
        "server",
        "A new server starts from a repo. Pick one of your servers for CI images.",
      );
    }
    if (state.image.trim()) {
      put("image", firstIssue(imageRefSchema.safeParse(state.image)));
    }
  }
  if (!state.server) put("server", "Pick a server.");
  if (state.postgres && state.postgresKind === "dedicated" && !newServer) {
    put(
      "postgres",
      "A dedicated database comes with a new server. On your own server, pick the free shared one.",
    );
  }
  const port = Number(state.port);
  if (!Number.isInteger(port) || port < 1 || port > 65_535) {
    put("port", "Use a port from 1 to 65535.");
  }
  if (state.domain.trim()) {
    put(
      "domain",
      newServer
        ? firstIssue(zoneNameSchema.safeParse(state.domain.trim()))
        : firstIssue(domainNameSchema.safeParse(state.domain.trim())),
    );
  }
  return errors;
}

export function toCreateAppInput(
  state: NewAppState,
): z.input<typeof createAppInput> {
  return {
    serverId: state.server,
    name: state.name.trim(),
    source:
      state.source === "git"
        ? { kind: "git", ...state.git }
        : {
            kind: "image",
            image: state.image.trim() ? state.image.trim() : undefined,
          },
    port: Number(state.port),
    deployNow: true,
    database:
      state.postgres && state.postgresKind === "shared" ? "shared" : "none",
  };
}

// The database part of the plan: what Orbit sets up, and what it costs per month.
export function postgresPlanOf(
  state: NewAppState,
  dedicatedCents: number | null,
) {
  if (!state.postgres) return { step: null, monthlyCents: 0 };
  return state.postgresKind === "shared"
    ? {
        step: "Give it its own Postgres database on the server, free, with DATABASE_URL set before the first deploy",
        monthlyCents: 0,
      }
    : {
        step: "Create a dedicated Postgres database server next to it",
        monthlyCents: dedicatedCents ?? 0,
      };
}

// The "New small server" path: one project plan with the server, the app and the extras.
export function toProjectInput(
  state: NewAppState,
  location: string,
): SetupProjectInput {
  return {
    name: state.name.trim(),
    size: "small",
    location: location as SetupProjectInput["location"],
    database: state.postgres ? state.postgresKind : "none",
    domain: state.domain.trim() ? state.domain.trim() : undefined,
    app: { ...state.git, port: Number(state.port) },
  };
}
