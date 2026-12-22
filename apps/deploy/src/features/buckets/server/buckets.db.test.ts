import { generateKeyPairSync, randomUUID } from "node:crypto";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import type { GitProviders } from "~/features/apps/server/git-providers";
import type { Actor } from "~/features/operations/operations";
import type { OperationsDeps } from "~/features/operations/server/service";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import * as identityPeople from "~/features/accounts/server/identity-test-people";
import { SUPERADMIN_EMAIL } from "~/features/accounts/server/superadmin";
import { useEdgeTestWorkspace } from "~/features/load-balancers/server/edge-test-workspace";
import {
  createEncryption,
  generateToken,
  hashToken,
} from "~/platform/encryption";
import { createGithubClient } from "~/providers/github/client";
import { createGitlabClient } from "~/providers/gitlab/client";
import {
  createFakeS3,
  FAKE_S3_ACCESS_KEY,
  FAKE_S3_SECRET_KEY,
} from "~/providers/object-storage/fake/fake-s3";

const databaseUrl = process.env.TEST_DATABASE_URL;

const box = createEncryption([`v1:${Buffer.alloc(32, 7).toString("base64")}`]);
const { privateKey } = generateKeyPairSync("rsa", {
  modulusLength: 2048,
  privateKeyEncoding: { type: "pkcs8", format: "pem" },
  publicKeyEncoding: { type: "spki", format: "pem" },
});
const notFound: typeof globalThis.fetch = () =>
  Promise.resolve(Response.json({ message: "Not Found" }, { status: 404 }));

const fake = createFakeS3({
  takenNames: ["someone-elses"],
  fullLocations: ["hel1"],
});
const s3Server = createServer(fake.listener);
let endpoint = "";
// Deploys read the keys through the real appBucketCredentials, so the env must name the fake before it loads.
if (databaseUrl) {
  await new Promise<void>((resolve) =>
    s3Server.listen(0, "127.0.0.1", resolve),
  );
  endpoint = `http://127.0.0.1:${(s3Server.address() as AddressInfo).port}`;
  vi.stubEnv("APP_BUCKETS_S3_ACCESS_KEY", FAKE_S3_ACCESS_KEY);
  vi.stubEnv("APP_BUCKETS_S3_SECRET_KEY", FAKE_S3_SECRET_KEY);
  vi.stubEnv("APP_BUCKETS_S3_DEV_ENDPOINT", endpoint);
}

describe.skipIf(!databaseUrl)("app buckets (database)", () => {
  const t = useEdgeTestWorkspace(databaseUrl);
  const git: GitProviders = {
    github: createGithubClient({
      config: {
        appId: "1",
        privateKey,
        slug: "dokkr-test",
        clientId: "",
        clientSecret: "",
      },
      fetch: notFound,
    }),
    githubWebhookSecret: "secret",
    githubVerifiesUser: false,
    gitlab: createGitlabClient({
      config: {
        clientId: "c",
        clientSecret: "s",
        baseUrl: "https://gitlab.test",
      },
      fetch: notFound,
    }),
  };
  let keysOn = true;
  // The platform owner. A row that already exists is reused and left in place.
  let ownerId = "";
  let ownerCreated = false;
  let m: Awaited<ReturnType<typeof load>> | null = null;

  const bucketDeps = {
    credentials: () =>
      Promise.resolve(
        keysOn
          ? {
              accessKey: FAKE_S3_ACCESS_KEY,
              secretKey: FAKE_S3_SECRET_KEY,
              devEndpoint: endpoint,
            }
          : null,
      ),
    secretBox: () => Promise.resolve(box),
  };

  async function load() {
    const { cloudDeps, deps: edgeDeps } = t.get();
    const { createRegistry } =
      await import("~/features/operations/server/registry");
    const { createServerCatalog } =
      await import("~/features/servers/server/catalog");
    const { createAppOperations } =
      await import("~/features/apps/server/operations");
    const { createBucketOperations } =
      await import("~/features/buckets/server/operations");
    const service = await import("~/features/buckets/server/service");
    const schema = await import("~/features/buckets/server/schema");
    const appsSchema = await import("~/features/apps/server/schema");
    const appServers = await import("~/features/apps/server/app-servers");
    const hostCommands = await import("~/features/apps/server/host-commands");
    const { AgentCommand } = await import("~/features/databases/server/schema");
    const serverDeps = {
      ...cloudDeps,
      catalog: createServerCatalog({ providers: cloudDeps.providers }),
      prepareAppServer: () =>
        Promise.resolve({
          userData: "#cloud-config\n",
          bootstrapTokenHash: hashToken(generateToken("oap")),
        }),
    };
    const appDeps = {
      ...serverDeps,
      git: () => Promise.resolve(git),
      secretBox: () => Promise.resolve(box),
      baseUrl: () => Promise.resolve("https://dokkr.test"),
    };
    const deps: OperationsDeps = {
      registry: createRegistry([
        ...Object.values(createAppOperations(appDeps)),
        ...Object.values(createBucketOperations(bucketDeps)),
      ]),
      guards: edgeDeps.guards,
    };
    return {
      deps,
      service,
      schema,
      appsSchema,
      appServers,
      hostCommands,
      AgentCommand,
    };
  }

  function mods() {
    if (!m) throw new Error("Not loaded.");
    return m;
  }

  beforeAll(async () => {
    m = await load();
    const existing =
      await identityPeople.findTestPersonByEmail(SUPERADMIN_EMAIL);
    if (existing) {
      ownerId = existing.id;
    } else {
      ownerId = randomUUID();
      ownerCreated = true;
      await identityPeople.createTestPerson({
        id: ownerId,
        name: "Owner",
        email: SUPERADMIN_EMAIL,
      });
    }
  });

  afterAll(async () => {
    await new Promise((resolve) => s3Server.close(resolve));
    if (ownerCreated) {
      await identityPeople.deleteTestIdentity({ userIds: [ownerId] });
    }
  });

  type Member = Awaited<ReturnType<typeof t.createMember>>;
  interface Acting {
    workspace: Member["workspace"];
    actor: Actor;
    user: { id: string };
  }

  // A workspace the platform owner belongs to, acting as the owner.
  async function ownerMember(): Promise<Acting & { member: Member }> {
    const member = await t.createMember();
    await identityPeople.addTestMember(member.workspace.id, ownerId, "owner");
    return {
      workspace: member.workspace,
      actor: { type: "user", userId: ownerId },
      user: { id: ownerId },
      member,
    };
  }

  async function run(member: Acting, operation: string, input: unknown) {
    const { db, operations } = t.get();
    const planned = await operations.runOperation(
      db,
      { workspace: member.workspace, actor: member.actor, operation, input },
      mods().deps,
    );
    if (!planned.ok) throw new Error(planned.message);
    if ("execution" in planned) {
      if (!planned.execution.ok) throw new Error(planned.execution.message);
      return planned.execution.result as Record<string, unknown>;
    }
    const approved = await operations.approvePlan(db, {
      planId: planned.plan.id,
      workspace: member.workspace,
      user: member.user,
    });
    if (!approved.ok) throw new Error(approved.message);
    const executed = await operations.executePlan(
      db,
      {
        planId: planned.plan.id,
        workspace: member.workspace,
        actor: member.actor,
      },
      mods().deps,
    );
    if (!executed.ok) throw new Error(executed.message);
    return executed.result as Record<string, unknown>;
  }

  async function plan(member: Acting, operation: string, input: unknown) {
    const { db, operations } = t.get();
    const planned = await operations.planOperation(
      db,
      { workspace: member.workspace, actor: member.actor, operation, input },
      mods().deps,
    );
    if (!planned.ok) throw new Error(planned.message);
    return planned.plan;
  }

  // An image app on a new app server, live with one image, so env changes restart it.
  async function liveApp(member: Acting & { member: Member }, name: string) {
    const { db, drizzle } = t.get();
    const server = await t.createServer(
      member.member,
      `apps-${randomUUID().slice(0, 6)}`,
    );
    const profile = await mods().appServers.registerAppServer(db, {
      workspaceId: member.workspace.id,
      serverResourceId: server.id,
      bootstrapTokenHash: hashToken(generateToken("oap")),
      now: new Date(),
    });
    const created = await run(member, "app.create", {
      serverId: server.id,
      name,
      source: { kind: "image" },
    });
    const appId = String(created.id);
    const { App, Deployment } = mods().appsSchema;
    const [live] = await db
      .insert(Deployment)
      .values({
        appId,
        workspaceId: member.workspace.id,
        number: 1,
        trigger: "ci",
        sourceKind: "image",
        sourceImage: `ghcr.io/acme/${name}:1`,
        image: `dokkr/${name}:1`,
        status: "live",
      })
      .returning();
    await db
      .update(App)
      .set({ currentDeploymentId: live?.id ?? null, status: "live" })
      .where(drizzle.eq(App.id, appId));
    return { appId, appServerId: profile.id };
  }

  // The env of the newest deploy or restart command queued for the server, opened.
  async function lastCommandEnv(appServerId: string) {
    const { db, drizzle } = t.get();
    const { AgentCommand, hostCommands } = mods();
    const [row] = await db
      .select()
      .from(AgentCommand)
      .where(drizzle.eq(AgentCommand.appServerId, appServerId))
      .orderBy(drizzle.desc(AgentCommand.createdAt))
      .limit(1);
    if (!row) throw new Error("No command queued.");
    const command = hostCommands.openHostCommand(row.payload, box, null);
    if (command.type !== "rollbackApp" && command.type !== "deployApp") {
      throw new Error(`Unexpected ${command.type}.`);
    }
    return { env: command.env, payload: JSON.stringify(row.payload) };
  }

  it("creates a bucket, attaches it with its own folder, sets S3 env at deploy, detaches and deletes it", async () => {
    const owner = await ownerMember();
    const name = `dokkr-test-${randomUUID().slice(0, 8)}`;

    const planned = await plan(owner, "bucket.create", {
      name,
      location: "nbg1",
    });
    expect(planned.paid).toBe(true);
    // Other tests may have made buckets, so this may or may not be the first one.
    const first = planned.cost.billedSeparately === true;
    expect(planned.effects.join("\n")).toMatch(
      first ? /Starts the Object Storage base fee/ : /No new base fee/,
    );
    const created = await run(owner, "bucket.create", {
      name,
      location: "nbg1",
    });
    expect(created).toMatchObject({ name, location: "nbg1" });
    expect(fake.bucketsIn("nbg1")).toContain(name);
    await expect(
      plan(owner, "bucket.create", { name, location: "fsn1" }),
    ).rejects.toThrow(/is taken/);
    await expect(
      run(owner, "bucket.create", { name: "someone-elses", location: "fsn1" }),
    ).rejects.toThrow(/is taken/);
    await expect(
      run(owner, "bucket.create", {
        name: `dokkr-test-${randomUUID().slice(0, 8)}`,
        location: "hel1",
      }),
    ).rejects.toThrow(/Helsinki \(hel1\) has no room for new buckets/);

    const { appId, appServerId } = await liveApp(owner, "shop");
    const attached = await run(owner, "app.bucket_attach", {
      appId,
      bucketId: created.id,
    });
    expect(attached).toMatchObject({ prefix: "apps/shop/" });
    expect(attached.restartDeploymentId).toEqual(expect.any(String));
    const { env, payload } = await lastCommandEnv(appServerId);
    expect(env).toMatchObject({
      S3_ENDPOINT: endpoint,
      S3_REGION: "nbg1",
      S3_BUCKET: name,
      S3_PREFIX: "apps/shop/",
      S3_ACCESS_KEY_ID: FAKE_S3_ACCESS_KEY,
      S3_SECRET_ACCESS_KEY: FAKE_S3_SECRET_KEY,
      AWS_ACCESS_KEY_ID: FAKE_S3_ACCESS_KEY,
      AWS_SECRET_ACCESS_KEY: FAKE_S3_SECRET_KEY,
      AWS_REGION: "nbg1",
      AWS_ENDPOINT_URL_S3: endpoint,
    });
    // Sealed in the queue, and nowhere in plans or audit events.
    expect(payload).not.toContain(FAKE_S3_SECRET_KEY);
    expect(await t.storedText(owner.workspace.id)).not.toContain(
      FAKE_S3_SECRET_KEY,
    );

    await expect(
      plan(owner, "app.bucket_attach", { appId, bucketId: created.id }),
    ).rejects.toThrow(/already uses bucket/);
    await expect(
      plan(owner, "bucket.delete", { id: created.id }),
    ).rejects.toThrow(/attached to "shop"/);

    const list = await mods().service.listWorkspaceBuckets(
      t.get().db,
      owner.workspace.id,
      bucketDeps,
    );
    expect(list.buckets).toEqual([
      expect.objectContaining({
        name,
        exists: true,
        apps: [{ id: appId, name: "shop", prefix: "apps/shop/" }],
      }),
    ]);

    const detached = await run(owner, "app.bucket_detach", { appId });
    // The restart waits for the one still building. Its env is built when it starts.
    expect(detached.restartDeploymentId).toEqual(expect.any(String));
    expect(
      await mods().service.appBucketEnv(t.get().db, {
        id: appId,
        workspaceId: owner.workspace.id,
      }),
    ).toEqual({});

    fake.putObject(name, "apps/shop/logo.png");
    await expect(
      plan(owner, "bucket.delete", { id: created.id }),
    ).rejects.toThrow(/not empty/);
    const client = (
      await import("~/providers/object-storage/s3")
    ).createS3Client({
      endpoint,
      region: "nbg1",
      accessKey: FAKE_S3_ACCESS_KEY,
      secretKey: FAKE_S3_SECRET_KEY,
      uriStyle: "path",
    });
    await client.deleteObject(name, "apps/shop/logo.png");
    const deletePlan = await plan(owner, "bucket.delete", { id: created.id });
    expect(deletePlan.destructive).toBe(true);
    expect(deletePlan.subject.label).toBe(name);
    await run(owner, "bucket.delete", { id: created.id });
    expect(fake.bucketsIn("nbg1")).not.toContain(name);
  });

  it("attaches the whole bucket when the app does not want its own folder, and the app's own variables win", async () => {
    const { db } = t.get();
    const owner = await ownerMember();
    const name = `dokkr-test-${randomUUID().slice(0, 8)}`;
    const created = await run(owner, "bucket.create", {
      name,
      location: "fsn1",
    });
    const { appId } = await liveApp(owner, "blog");
    const { setEnvValues } = await import("~/features/apps/server/env-vars");
    await setEnvValues(db, appId, { AWS_REGION: "eu-west-1" }, box);
    await run(owner, "app.bucket_attach", {
      appId,
      bucketId: created.id,
      ownFolder: false,
    });
    const env = await mods().service.appBucketEnv(
      db,
      { id: appId, workspaceId: owner.workspace.id },
      bucketDeps,
    );
    expect(env).not.toHaveProperty("S3_PREFIX");
    expect(env.S3_BUCKET).toBe(name);
    const { mergeBucketEnv } = await import("~/features/buckets/buckets");
    const { readEnv } = await import("~/features/apps/server/env-vars");
    expect(mergeBucketEnv(env, await readEnv(db, appId, box)).AWS_REGION).toBe(
      "eu-west-1",
    );
    await run(owner, "app.bucket_detach", { appId });
    await run(owner, "bucket.delete", { id: created.id });
  });

  it("refuses everyone but the platform owner and never gives their apps keys", async () => {
    const { db } = t.get();
    const stranger = await t.createMember();
    await expect(
      plan(stranger, "bucket.create", {
        name: "stranger-files",
        location: "fsn1",
      }),
    ).rejects.toThrow(/not available/);
    expect(await mods().service.bucketsAllowedForUser(stranger.user.id)).toBe(
      false,
    );
    expect(await mods().service.bucketsAllowedForUser(ownerId)).toBe(true);

    // Rows written past the guards still give the stranger's app nothing.
    const { appId } = await liveApp(
      { ...stranger, member: stranger },
      "sneaky",
    );
    const { Bucket, AppBucket } = mods().schema;
    const [bucket] = await db
      .insert(Bucket)
      .values({
        workspaceId: stranger.workspace.id,
        name: `dokkr-test-${randomUUID().slice(0, 8)}`,
        location: "fsn1",
      })
      .returning();
    if (!bucket) throw new Error("No bucket row.");
    await db
      .insert(AppBucket)
      .values({ appId, bucketId: bucket.id, prefix: null });
    await expect(
      plan(stranger, "app.bucket_detach", { appId }),
    ).rejects.toThrow(/not available/);
    expect(
      await mods().service.appBucketEnv(
        db,
        { id: appId, workspaceId: stranger.workspace.id },
        bucketDeps,
      ),
    ).toEqual({});
  });

  it("refuses to create or attach while app storage has no keys", async () => {
    const owner = await ownerMember();
    keysOn = false;
    try {
      await expect(
        plan(owner, "bucket.create", { name: "no-keys-yet", location: "fsn1" }),
      ).rejects.toThrow(/App storage is not set up/);
    } finally {
      keysOn = true;
    }
  });
});
