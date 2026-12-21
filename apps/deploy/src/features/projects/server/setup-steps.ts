import type { z } from "zod/v4";
import type { addDatabaseInput } from "~/features/app-databases/app-databases";
import type {
  addDomainInput,
  createAppInput,
  deployAppInput,
} from "~/features/apps/apps";
import type { createDatabaseInput } from "~/features/databases/databases";
import type { createZoneInput, setRecordInput } from "~/features/dns/dns";
import type { purchaseDomainInput } from "~/features/domains/domains";
import type { createNetworkInput } from "~/features/networks/networks";
import type { BundleDraft } from "~/features/operations/server/bundle";
import type { setupProjectInput } from "~/features/projects/projects";
import type { createServerInput } from "~/features/servers/servers";
import type { createVolumeInput } from "~/features/volumes/volumes";
import { NEW_APP_NEEDS_APPROVAL } from "~/features/apps/apps";
import { stepRef } from "~/features/operations/bundle";
import { bundleStep } from "~/features/operations/server/bundle";
import { locationLabel } from "~/features/projects/projects";

type SetupInput = z.output<typeof setupProjectInput>;
type ServerInput = z.input<typeof createServerInput>;
type DatabaseInput = z.input<typeof createDatabaseInput>;
type VolumeInput = z.input<typeof createVolumeInput>;

// The private network that joins the server and the database.
export type ProjectNetwork =
  | { kind: "existing"; id: string; name: string }
  | { kind: "new"; name: string; ipRange: string; zone: string };

// What the planner looked up for the defaults.
export interface SetupFacts {
  serverType: string;
  image: string;
  sshKeyIds: string[];
  // Null when the project has no database.
  network: ProjectNetwork | null;
}

// Turns the simple project input into ordered operation steps. Later steps refer to the
// server, network and domain that earlier steps make.
export function buildSetupSteps(
  input: SetupInput,
  facts: SetupFacts,
): BundleDraft {
  const { name, location } = input;
  const steps: BundleDraft["steps"] = [];
  const network = input.database === "dedicated" ? facts.network : null;
  const shared = input.database === "shared";
  const buying = Boolean(input.domain && input.buyDomain);

  // The paid, non-refundable step goes first: a declined card stops the bundle before anything is made.
  if (input.domain && buying) {
    steps.push(
      bundleStep<z.input<typeof purchaseDomainInput>>({
        key: "domain",
        title: "Domain",
        summary: `Buy domain ${input.domain}`,
        operation: "domain.purchase",
        input: { domain: input.domain, autoRenew: true },
      }),
    );
  }
  const networkId =
    network?.kind === "existing"
      ? network.id
      : network?.kind === "new"
        ? stepRef("network", "id")
        : undefined;

  if (network?.kind === "new") {
    steps.push(
      bundleStep<z.input<typeof createNetworkInput>>({
        key: "network",
        title: "Private network",
        summary: `Make a private network "${network.name}" for the server and the database`,
        operation: "network.create",
        input: {
          name: network.name,
          ipRange: network.ipRange,
          networkZone: network.zone as z.input<
            typeof createNetworkInput
          >["networkZone"],
        },
      }),
    );
  }

  const server: ServerInput = {
    name,
    location,
    serverType: facts.serverType,
    image: facts.image,
    sshKeyIds: facts.sshKeyIds,
    backups: true,
    publicIpv4: true,
    publicIpv6: true,
    // Projects run apps, so the server gets Docker, Caddy and the Dokkr agent.
    appServer: true,
  };
  steps.push(
    bundleStep<ServerInput>({
      key: "server",
      title: "Server",
      summary: `Launch server "${name}"`,
      operation: "server.create",
      input: networkId ? { ...server, networkId } : server,
      placeholder:
        network?.kind === "new"
          ? {
              input: server,
              effects: [
                `Join private network "${network.name}" from step 1, so the server reaches the database`,
              ],
            }
          : undefined,
    }),
  );

  if (input.database === "dedicated") {
    const database: DatabaseInput = {
      name: `${name}-db`,
      location,
      size: "small",
    };
    steps.push(
      bundleStep<DatabaseInput>({
        key: "database",
        title: "Database",
        summary: `Create Postgres database "${name}-db"`,
        operation: "database.create",
        input: networkId ? { ...database, networkId } : database,
        placeholder:
          network?.kind === "new"
            ? {
                input: database,
                replaceEffects: true,
                effects: [
                  `Launch a Postgres database server in ${locationLabel(location)} with a small preset`,
                  `Join private network "${network.name}" from step 1. Only servers in that network can connect, over TLS.`,
                  "Copy the database every night, encrypted, to the locked backup bucket, kept 30 days",
                  "Soroi Deploy shows the admin password once, on the database page",
                ],
              }
            : undefined,
      }),
    );
  }

  if (input.storageGb !== undefined) {
    const volume: VolumeInput = {
      name: `${name}-data`,
      sizeGb: input.storageGb,
      location,
      automount: true,
    };
    steps.push(
      bundleStep<VolumeInput>({
        key: "storage",
        title: "Extra disk",
        summary: `Add a ${input.storageGb} GB extra disk to "${name}"`,
        operation: "volume.create",
        input: { ...volume, serverId: stepRef("server", "id") },
        placeholder: {
          input: volume,
          effects: [`Attach it to server "${name}" and mount it under /mnt`],
        },
      }),
    );
  }

  const app = input.app;
  if (app) {
    steps.push(
      bundleStep<z.input<typeof createAppInput>>({
        key: "app",
        title: "App",
        summary: `Deploy ${app.repo} (${app.branch}) as app "${name}"`,
        operation: "app.create",
        input: {
          serverId: stepRef("server", "id"),
          name,
          source: {
            kind: "git",
            connectionId: app.connectionId,
            repo: app.repo,
            branch: app.branch,
          },
          ...(app.port ? { port: app.port } : {}),
          // With a shared database the deploy waits for DATABASE_URL (the steps below).
          deployNow: !shared,
        },
        placeholder: {
          effects: [
            `Create app "${name}" on the new server`,
            shared
              ? `Deploy the head of ${app.branch} once its database is ready, and again on every push`
              : `Deploy the head of ${app.branch} now, and again on every push`,
            "Build with the repo's Dockerfile when it has one, else detect the language",
          ],
          sensitive: NEW_APP_NEEDS_APPROVAL,
        },
      }),
    );
    if (shared) {
      steps.push(
        bundleStep<z.input<typeof addDatabaseInput>>({
          key: "app_database",
          title: "Database",
          summary: `Give app "${name}" a Postgres database on the server`,
          operation: "app.add_database",
          input: { appId: stepRef("app", "id") },
          placeholder: {
            effects: [
              `Start Postgres on server "${name}", shared by its apps. Free`,
              `Create a database and a role for app "${name}" that owns only it`,
              "Set DATABASE_URL, PGHOST, PGPORT, PGDATABASE, PGUSER and PGPASSWORD for the app. Soroi Deploy shows the password once on the app page",
              "Copy the database every night, encrypted, to the locked backup bucket, kept 30 days. Only apps on this server can connect",
            ],
          },
        }),
        bundleStep<z.input<typeof deployAppInput>>({
          key: "deploy",
          title: "First deploy",
          summary: `Deploy app "${name}"`,
          operation: "app.deploy",
          input: { appId: stepRef("app", "id") },
          placeholder: {
            effects: [
              `Build and deploy the head of ${app.branch} with DATABASE_URL in place`,
            ],
          },
        }),
      );
    }
  }

  const zoneStep = (domain: string) =>
    buying
      ? []
      : [
          bundleStep<z.input<typeof createZoneInput>>({
            key: "domain",
            title: "Domain",
            summary: `Add domain ${domain}`,
            operation: "zone.create",
            input: { name: domain },
          }),
        ];

  if (input.domain && app) {
    const domain = input.domain;
    steps.push(
      ...zoneStep(domain),
      ...[domain, `www.${domain}`].map((host, index) =>
        bundleStep<z.input<typeof addDomainInput>>({
          key: index === 0 ? "app_domain" : "app_www",
          title: index === 0 ? "App domain" : "www address",
          operation: "app.add_domain",
          input: { appId: stepRef("app", "id"), domain: host, dns: "dokkr" },
          placeholder: {
            summary: `Serve the app on https://${host}`,
            effects: [
              `Point ${host} to the new server and serve the app there with automatic HTTPS`,
            ],
          },
        }),
      ),
    );
  } else if (input.domain) {
    const domain = input.domain;
    steps.push(
      ...zoneStep(domain),
      bundleStep<z.input<typeof setRecordInput>>({
        key: "domain_ip",
        title: "Domain address",
        operation: "dns_record.set",
        input: {
          zoneId: stepRef("domain", "id"),
          name: "@",
          type: "A",
          values: [stepRef("server", "ipv4")],
        },
        placeholder: {
          summary: `Point ${domain} to the server`,
          effects: [`Point ${domain} to the new server's IPv4 address`],
        },
      }),
      bundleStep<z.input<typeof setRecordInput>>({
        key: "domain_www",
        title: "www address",
        operation: "dns_record.set",
        input: {
          zoneId: stepRef("domain", "id"),
          name: "www",
          type: "CNAME",
          values: [`${domain}.`],
        },
        placeholder: {
          summary: `Point www.${domain} to ${domain}`,
          effects: [`Point www.${domain} to ${domain}`],
        },
      }),
    );
  }

  return {
    summary: `Set up project "${name}"`,
    subject: { type: "server", id: null, label: name },
    steps,
  };
}
