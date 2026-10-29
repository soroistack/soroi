import { generateKeyPairSync, randomUUID } from "node:crypto";
import type { Actor } from "~/features/operations/operations";
import type { FakeHetzner } from "~/providers/hetzner/fake/fake-hetzner";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { fakeProjectProviders } from "~/features/cloud-resources/server/fake-project-providers";
import { createFakeHetzner } from "~/providers/hetzner/fake/fake-hetzner";
import { createManualClock } from "~/providers/hetzner/fake/manual-clock";

const databaseUrl = process.env.TEST_DATABASE_URL;

function field(bytes: Uint8Array) {
  const out = Buffer.alloc(4 + bytes.length);
  out.writeUInt32BE(bytes.length);
  out.set(bytes, 4);
  return out;
}

function ed25519PublicKey(comment: string) {
  const { publicKey } = generateKeyPairSync("ed25519");
  const jwk = publicKey.export({ format: "jwk" });
  const raw = Buffer.from(jwk.x ?? "", "base64url");
  const blob = Buffer.concat([field(Buffer.from("ssh-ed25519")), field(raw)]);
  return `ssh-ed25519 ${blob.toString("base64")} ${comment}`;
}

describe.skipIf(!databaseUrl)("SSH key operations (database)", () => {
  const prefix = `test-${randomUUID().slice(0, 8)}`;
  const fakes = new Map<string, FakeHetzner>();
  const cloudDeps = { providers: fakeProjectProviders(fakes) };
  const userIds: string[] = [];
  const workspaceIds: string[] = [];
  let modules: Awaited<ReturnType<typeof loadModules>>;
  let projectId = "";
  let fake: FakeHetzner;

  async function loadModules() {
    const { db, pool } = await import("~/platform/db");
    const operations = await import("~/features/operations/server/service");
    const { createRegistry } =
      await import("~/features/operations/server/registry");
    const { createSshKeyOperations } =
      await import("~/features/ssh-keys/server/operations");
    const cloud = await import("~/features/cloud-resources/server/service");
    const { CloudResource } =
      await import("~/features/cloud-resources/server/schema");
    const { HetznerProject } =
      await import("~/features/project-pool/server/schema");
    const { Workspace } = await import("~/features/workspaces/server/schema");
    const workspaces = await import("~/features/workspaces/server/service");
    const { user } = await import("~/features/accounts/server/auth-schema");
    const { AuditEvent } = await import("~/features/audit/server/schema");
    const { OperationPlan } =
      await import("~/features/operations/server/schema");
    const drizzle = await import("drizzle-orm");
    const sshKeyOps = createSshKeyOperations(cloudDeps);
    return {
      db,
      pool,
      operations,
      cloud,
      CloudResource,
      HetznerProject,
      Workspace,
      workspaces,
      user,
      AuditEvent,
      OperationPlan,
      drizzle,
      deps: {
        registry: createRegistry([sshKeyOps.create, sshKeyOps.remove]),
        guards: {
          checkQuota: () => Promise.resolve({ ok: true as const }),
          checkSpendCap: () => Promise.resolve({ ok: true as const }),
        },
      },
    };
  }

  async function createMember() {
    const { db, user, Workspace, workspaces, drizzle } = modules;
    const id = randomUUID();
    await db
      .insert(user)
      .values({ id, name: "Key tester", email: `${id}@example.test` });
    userIds.push(id);
    const created = await workspaces.createPersonalWorkspace(db, {
      id,
      name: "Key tester",
    });
    workspaceIds.push(created.id);
    const [workspace] = await db
      .update(Workspace)
      .set({ hetznerProjectId: projectId })
      .where(drizzle.eq(Workspace.id, created.id))
      .returning();
    if (!workspace) throw new Error("No workspace row.");
    const actor: Actor = { type: "user", userId: id };
    return { workspace, actor, user: { id } };
  }

  beforeAll(async () => {
    vi.stubEnv("POSTGRES_URL", databaseUrl ?? "");
    vi.stubEnv("BASE_URL", "http://localhost:3000");
    vi.stubEnv("AUTH_SECRET", "test-secret-test-secret");
    vi.stubEnv(
      "ENCRYPTION_KEYS",
      `v1:${Buffer.alloc(32, 7).toString("base64")}`,
    );
    modules = await loadModules();
    const [project] = await modules.db
      .insert(modules.HetznerProject)
      .values({
        name: `${prefix}-project`,
        encryptedToken: "v1:x:y:z",
        acceptsWorkspaces: false,
      })
      .returning();
    if (!project) throw new Error("No project row.");
    projectId = project.id;
    fake = createFakeHetzner({ seed: false, clock: createManualClock() });
    fakes.set(projectId, fake);
  });

  afterAll(async () => {
    const { db, drizzle, pool } = modules;
    const { CloudResource, OperationPlan, Workspace, HetznerProject, user } =
      modules;
    await db
      .delete(CloudResource)
      .where(drizzle.eq(CloudResource.hetznerProjectId, projectId));
    if (workspaceIds.length > 0) {
      await db
        .delete(OperationPlan)
        .where(drizzle.inArray(OperationPlan.workspaceId, workspaceIds));
      await db
        .delete(Workspace)
        .where(drizzle.inArray(Workspace.id, workspaceIds));
    }
    if (userIds.length > 0) {
      await db.delete(user).where(drizzle.inArray(user.id, userIds));
    }
    await db
      .delete(HetznerProject)
      .where(drizzle.like(HetznerProject.name, `${prefix}%`));
    await pool.end();
    vi.unstubAllEnvs();
  });

  it("adds a key in Hetzner and in the mirror, then deletes it from both", async () => {
    const { db, operations, cloud, deps, AuditEvent, drizzle } = modules;
    const member = await createMember();
    const publicKey = ed25519PublicKey("kaarel@laptop");

    const created = await operations.runOperation(
      db,
      {
        workspace: member.workspace,
        actor: member.actor,
        operation: "ssh_key.create",
        input: { name: " laptop ", publicKey },
      },
      deps,
    );
    if (!created.ok || !("execution" in created) || !created.execution.ok) {
      throw new Error("Expected an executed plan.", { cause: created });
    }
    expect(created.decision).toEqual({ outcome: "auto" });
    expect(created.plan.effects).toEqual([
      'Add SSH key "laptop" (ED25519, comment "kaarel@laptop")',
    ]);

    const tag = cloud.workspaceTag(member.workspace.id);
    expect(fake.state.sshKeys).toHaveLength(1);
    expect(fake.state.sshKeys[0]).toMatchObject({
      name: `${tag}-laptop`,
      public_key: publicKey,
      labels: {
        "orbit.workspace": member.workspace.id,
        "orbit.managed": "true",
      },
    });
    const [mirrored] = await cloud.listResources(
      db,
      member.workspace.id,
      "ssh_key",
    );
    expect(mirrored).toMatchObject({
      name: "laptop",
      hetznerName: `${tag}-laptop`,
      hetznerId: String(fake.state.sshKeys[0]?.id),
    });
    expect(created.execution.result).toEqual({
      id: mirrored?.id,
      name: "laptop",
      fingerprint: fake.state.sshKeys[0]?.fingerprint,
    });
    const events = await db
      .select()
      .from(AuditEvent)
      .where(drizzle.eq(AuditEvent.workspaceId, member.workspace.id));
    expect(
      events.find((event) => event.type === "operation.executed"),
    ).toMatchObject({ subjectType: "ssh_key", subjectLabel: "laptop" });

    if (!mirrored) throw new Error("No mirrored key.");
    const planned = await operations.runOperation(
      db,
      {
        workspace: member.workspace,
        actor: member.actor,
        operation: "ssh_key.delete",
        input: { id: mirrored.id },
      },
      deps,
    );
    if (!planned.ok) throw new Error(planned.message);
    expect(planned.decision).toEqual({ outcome: "confirm" });
    expect(planned.plan.status).toBe("pending");
    expect(planned.plan.destructive).toBe(true);
    expect(planned.plan.effects[0]).toBe(
      `Delete SSH key "laptop" (ED25519, comment "kaarel@laptop", fingerprint ${mirrored.data.fingerprint})`,
    );
    expect(fake.state.sshKeys).toHaveLength(1);

    const approved = await operations.approvePlan(db, {
      planId: planned.plan.id,
      workspace: member.workspace,
      user: member.user,
    });
    expect(approved.ok).toBe(true);
    const executed = await operations.executePlan(
      db,
      {
        planId: planned.plan.id,
        workspace: member.workspace,
        actor: member.actor,
      },
      deps,
    );
    expect(executed).toMatchObject({ ok: true, plan: { status: "executed" } });
    expect(fake.state.sshKeys).toEqual([]);
    expect(
      await cloud.getResource(db, member.workspace.id, "ssh_key", mirrored.id),
    ).toBe(null);
  });

  it("refuses a second key with the same name or the same public key", async () => {
    const { db, operations, deps } = modules;
    const member = await createMember();
    const publicKey = ed25519PublicKey("one");
    const run = (name: string, key: string) =>
      operations.runOperation(
        db,
        {
          workspace: member.workspace,
          actor: member.actor,
          operation: "ssh_key.create",
          input: { name, publicKey: key },
        },
        deps,
      );
    const first = await run("desk", publicKey);
    expect(first.ok && "execution" in first && first.execution.ok).toBe(true);
    await expect(run("desk", ed25519PublicKey("two"))).rejects.toThrow(
      /already exists/,
    );
    await expect(run("other", publicKey)).rejects.toThrow(/already added/);
  });

  it("maps a Hetzner duplicate key in another workspace to a clear error", async () => {
    const { db, operations, deps } = modules;
    const first = await createMember();
    const second = await createMember();
    const publicKey = ed25519PublicKey("shared");
    const run = (member: typeof first) =>
      operations.runOperation(
        db,
        {
          workspace: member.workspace,
          actor: member.actor,
          operation: "ssh_key.create",
          input: { name: "shared", publicKey },
        },
        deps,
      );
    await run(first);
    const result = await run(second);
    if (!result.ok || !("execution" in result)) throw new Error("No run.");
    expect(result.execution).toMatchObject({ ok: false, reason: "failed" });
    if (result.execution.ok) throw new Error("Expected a failure.");
    expect(result.execution.message).toContain(
      "Each public key can be added once",
    );
  });

  it("does not let another workspace plan the delete of a key", async () => {
    const { db, operations, cloud, deps } = modules;
    const owner = await createMember();
    const other = await createMember();
    await operations.runOperation(
      db,
      {
        workspace: owner.workspace,
        actor: owner.actor,
        operation: "ssh_key.create",
        input: { name: "mine", publicKey: ed25519PublicKey("mine") },
      },
      deps,
    );
    const [key] = await cloud.listResources(db, owner.workspace.id, "ssh_key");
    if (!key) throw new Error("No key.");
    await expect(
      operations.runOperation(
        db,
        {
          workspace: other.workspace,
          actor: other.actor,
          operation: "ssh_key.delete",
          input: { id: key.id },
        },
        deps,
      ),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
  });
});
