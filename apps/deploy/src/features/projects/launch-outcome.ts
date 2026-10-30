// What a finished "Set up a project" bundle made, read from its step results.
// Results are stored JSON, so every field is checked before use.

interface StepResult {
  key: string;
  status: string;
  result: unknown;
}

function field(value: unknown, key: string) {
  if (typeof value !== "object" || value === null) return undefined;
  return (value as Record<string, unknown>)[key];
}

function text(value: unknown, key: string) {
  const found = field(value, key);
  return typeof found === "string" && found.length > 0 ? found : null;
}

function resultOf(steps: readonly StepResult[], key: string) {
  const step = steps.find((entry) => entry.key === key);
  return step?.status === "done" ? step.result : null;
}

export function launchOutcome(steps: readonly StepResult[]) {
  const server = resultOf(steps, "server");
  const database = resultOf(steps, "database");
  const domain = resultOf(steps, "domain");
  const storage = resultOf(steps, "storage");
  const app = resultOf(steps, "app");
  // With a shared database the first deploy is a step of its own, after the database.
  const deploy = resultOf(steps, "deploy");
  const appDatabase = resultOf(steps, "app_database");
  const appDeployment = field(app, "deployment") ?? deploy;
  const nameservers = field(domain, "nameservers");
  const serverId = text(server, "id");
  const ipv4 = text(server, "ipv4");
  const databaseId = text(database, "id");
  const host = text(database, "host");
  const port = field(database, "port");
  const user = text(database, "user");
  const dbName = text(database, "database");
  const domainId = text(domain, "id");
  const storageId = text(storage, "id");
  const appId = text(app, "id");

  return {
    server:
      serverId === null
        ? null
        : {
            id: serverId,
            name: text(server, "name") ?? "server",
            ipv4,
            ssh: ipv4 ? `ssh root@${ipv4}` : null,
          },
    database:
      databaseId === null
        ? null
        : {
            id: databaseId,
            name: text(database, "name") ?? "database",
            // No password: it shows once on the database page.
            url:
              host && user && dbName
                ? `postgres://${user}@${host}:${typeof port === "number" ? port : 5432}/${dbName}`
                : null,
          },
    domain:
      domainId === null
        ? null
        : {
            id: domainId,
            name: text(domain, "name") ?? "",
            // Bought in Orbit: the nameservers are already set at the registrar.
            purchased: field(domain, "purchased") === true,
            emailVerification: field(domain, "emailVerification") === true,
            nameservers: Array.isArray(nameservers)
              ? nameservers.filter(
                  (entry): entry is string => typeof entry === "string",
                )
              : [],
          },
    sharedDatabase:
      text(appDatabase, "databaseId") === null
        ? null
        : {
            name: text(appDatabase, "database") ?? "database",
            // The password shows once on the app page.
            host: text(appDatabase, "host"),
          },
    storage:
      storageId === null
        ? null
        : { id: storageId, name: text(storage, "name") ?? "disk" },
    app:
      appId === null
        ? null
        : {
            id: appId,
            name: text(app, "name") ?? "app",
            // The first deploy, so the result can open its live log.
            deploymentId: text(appDeployment, "deploymentId"),
          },
  };
}

export type LaunchOutcome = ReturnType<typeof launchOutcome>;
