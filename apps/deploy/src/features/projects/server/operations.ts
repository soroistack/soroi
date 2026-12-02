import type { ServerDeps } from "~/features/servers/server/service";
import type { DbOrTx } from "~/platform/db";
import { TRPCError } from "@trpc/server";
import {
  defaultCloudDeps,
  listResources,
} from "~/features/cloud-resources/server/service";
import { parseCidr, rangesOverlap } from "~/features/networks/ip-ranges";
import { networkZoneOf } from "~/features/networks/networks";
import { defineBundleOperation } from "~/features/operations/server/bundle";
import {
  locationLabel,
  pickServerType,
  pickUbuntuLts,
  PROJECT_SIZES,
  setupProjectInput,
} from "~/features/projects/projects";
import { buildSetupSteps } from "~/features/projects/server/setup-steps";
import { getCreateOptions } from "~/features/servers/server/service";

// The same ranges the database feature tries for its default network.
const NETWORK_RANGES = [
  "10.0.0.0/16",
  "10.10.0.0/16",
  "10.20.0.0/16",
  "172.16.0.0/16",
];

// The workspace network the database joins: one with a subnet in the location's zone,
// "default" first. Without one, the bundle makes a new one with a free range.
export async function findProjectNetwork(
  db: DbOrTx,
  workspaceId: string,
  location: string,
) {
  const zone = networkZoneOf(location);
  if (!zone)
    throw new TRPCError({ code: "BAD_REQUEST", message: "Unknown location." });
  const networks = await listResources(db, workspaceId, "network");
  const inZone = networks.filter((network) =>
    network.data.subnets.some((subnet) => subnet.networkZone === zone),
  );
  const existing =
    inZone.find((network) => network.name === "default") ?? inZone[0];
  if (existing) {
    return { kind: "existing" as const, id: existing.id, name: existing.name };
  }
  const used = networks.flatMap((network) => {
    const parsed = parseCidr(network.data.ipRange);
    return parsed.ok ? [parsed.range] : [];
  });
  const ipRange = NETWORK_RANGES.find((cidr) => {
    const parsed = parseCidr(cidr);
    return (
      parsed.ok && !used.some((range) => rangesOverlap(range, parsed.range))
    );
  });
  if (!ipRange) {
    throw new TRPCError({
      code: "PRECONDITION_FAILED",
      message:
        "Soroi Deploy found no free private range for the project's network. Remove a network or set up the database from the Databases page.",
    });
  }
  const taken = networks.some((network) => network.name === "default");
  return {
    kind: "new" as const,
    name: taken ? `default-${zone}` : "default",
    ipRange,
    zone,
  };
}

// Tests pass deps with a fake Hetzner. The registry uses the default.
export function createProjectOperations(deps: ServerDeps = defaultCloudDeps) {
  const setup = defineBundleOperation({
    name: "project.setup",
    toolName: "setup_project",
    description:
      'Sets up a whole project in one plan with one approval: a server (size small, medium or large; Ubuntu LTS; daily backups; the workspace\'s SSH keys; the "default" firewall), set up as an app server, and optionally an app deployed from a GitHub or GitLab repo (pushes deploy it), Postgres, an extra disk, and a domain pointed at the server (serving the app over HTTPS when there is one): one the user owns, or one Soroi Deploy buys first with buyDomain (check it with search_domains). Postgres has two options: database "shared" (recommended for small apps: free, the app gets its own database on a Postgres on the new server, backed up, DATABASE_URL set before the first deploy) or "dedicated" (a managed database server in the same private network, paid, for big or busy databases). Prefer this tool over separate calls when the user asks for a server together with an app, a database, a domain or storage; for an app, get connectionId and repo from the apps git connections. Paid: the plan shows every step, one monthly total, and the one-off price of a domain it buys. Steps run in order; if one fails, Soroi Deploy stops and keeps the earlier steps.',
    input: setupProjectInput,
    build: async (ctx, input) => {
      const options = await getCreateOptions(ctx.db, ctx.workspace, deps);
      const serverType = pickServerType(
        options.serverTypes,
        input.location,
        input.size,
      );
      if (!serverType) {
        throw new TRPCError({
          code: "PRECONDITION_FAILED",
          message: `No ${PROJECT_SIZES[input.size].label.toLowerCase()} server is available in ${locationLabel(input.location)} right now. Pick another location or size.`,
        });
      }
      const image = pickUbuntuLts(options.images);
      if (!image) {
        throw new TRPCError({
          code: "PRECONDITION_FAILED",
          message: "Ubuntu is not available right now. Try again later.",
        });
      }
      const sshKeyIds = input.sshKeyIds ?? options.sshKeys.map((key) => key.id);
      if (sshKeyIds.length === 0) {
        throw new TRPCError({
          code: "PRECONDITION_FAILED",
          message:
            "Add an SSH key first. Soroi Deploy never sets root passwords, so the key is how you log in.",
        });
      }
      if (input.app) {
        const { requireGitConnection } =
          await import("~/features/apps/server/service");
        await requireGitConnection(
          ctx.db,
          ctx.workspace.id,
          input.app.connectionId,
        );
      }
      if (input.database === "shared" && !input.app) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message:
            'A shared database belongs to an app. Add an app, or pick database "dedicated".',
        });
      }
      const network =
        input.database === "dedicated"
          ? await findProjectNetwork(ctx.db, ctx.workspace.id, input.location)
          : null;
      return buildSetupSteps(input, {
        serverType: serverType.name,
        image,
        sshKeyIds,
        network,
      });
    },
  });

  return { setup };
}

export const projectOperations = createProjectOperations();
