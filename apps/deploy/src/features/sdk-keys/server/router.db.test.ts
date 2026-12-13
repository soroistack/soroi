import type { TRPCContext } from "~/platform/trpc";
import { hashSecretKey } from "@soroi/suite/project-keys";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import * as identityPeople from "~/features/accounts/server/identity-test-people";

const databaseUrl = process.env.TEST_DATABASE_URL;

// Account owns schema "keys" and its migrations. This is a copy of Account's first keys
// migration (apps/account/src/features/keys/server/migrations.ts), for the test database only.
const KEYS_SCHEMA = [
  "create schema if not exists keys",
  `create table if not exists keys.project_keys (
    id uuid primary key default gen_random_uuid(),
    workspace_id uuid not null references auth.workspaces(id) on delete cascade,
    name text not null,
    public_key text not null unique,
    secret_hash text not null unique,
    secret_hint text not null,
    products text[] not null,
    created_by uuid references auth.users(id) on delete set null,
    created_at timestamptz not null default now(),
    last_used_at timestamptz,
    revoked_at timestamptz
  )`,
];

describe.skipIf(!databaseUrl)("SDK keys router (database)", () => {
  let modules: Awaited<ReturnType<typeof loadModules>>;
  const userIds: string[] = [];
  const workspaceIds: string[] = [];

  async function loadModules() {
    const { db, pool } = await import("~/platform/db");
    const trpc = await import("~/platform/trpc");
    const { sdkKeysRouter } = await import("~/features/sdk-keys/server/router");
    const { identityQuery } =
      await import("~/features/accounts/server/service");
    const createCaller = trpc.createCallerFactory(sdkKeysRouter);
    return { db, pool, trpc, createCaller, identityQuery };
  }

  async function createPerson(name: string) {
    const person = await identityPeople.createTestPerson({ name });
    userIds.push(person.id);
    return person;
  }

  // A Soroi workspace without Deploy: SDK keys must work there too.
  async function createWorkspace(owner: { id: string; name: string }) {
    const workspace = await identityPeople.createSoroiWorkspace(owner);
    workspaceIds.push(workspace.id);
    return workspace;
  }

  function callerFor(
    account: { id: string; name: string; email: string },
    workspaceId: string | null,
  ) {
    const context: TRPCContext = {
      db: modules.db,
      headers: new Headers(),
      session: {
        user: { ...account, emailVerified: true },
        session: {
          id: "session",
          method: "password",
          workspaceId,
          reauthAt: new Date(),
          providerEmail: null,
        },
      },
      connectionParams: null,
    };
    return modules.createCaller(context);
  }

  beforeAll(async () => {
    vi.stubEnv("POSTGRES_URL", databaseUrl ?? "");
    vi.stubEnv("BASE_URL", "http://localhost:3000");
    vi.stubEnv("AUTH_SECRET", "test-secret-test-secret-test-secret");
    vi.stubEnv(
      "ENCRYPTION_KEYS",
      `v1:${Buffer.alloc(32, 7).toString("base64")}`,
    );
    modules = await loadModules();
    // The first person makes the "auth" schema that the keys table points at.
    await createPerson("Setup");
    for (const statement of KEYS_SCHEMA) {
      await modules.identityQuery(statement, []);
    }
  });

  afterAll(async () => {
    await identityPeople.deleteTestIdentity({ userIds, workspaceIds });
    await identityPeople.closeTestIdentity();
    await modules.pool.end();
    vi.unstubAllEnvs();
  });

  it("makes, lists and revokes keys in a workspace without Deploy", async () => {
    const ada = await createPerson("Ada");
    const workspace = await createWorkspace(ada);
    const caller = callerFor(ada, workspace.id);

    const created = await caller.create({
      name: "Shop",
      products: ["errors", "email", "errors"],
    });
    expect(created.publicKey).toMatch(/^pk_/);
    expect(created.secretKey).toMatch(/^sk_/);

    const { rows } = await modules.identityQuery<{
      secret_hash: string;
      products: string[];
      created_by: string;
    }>(
      "select secret_hash, products, created_by from keys.project_keys where id = $1",
      [created.id],
    );
    expect(rows[0]).toEqual({
      secret_hash: hashSecretKey(created.secretKey),
      products: ["errors", "email"],
      created_by: ada.id,
    });

    const list = await caller.list();
    expect(list.canManage).toBe(true);
    expect(list.workspaceName).toBe("Ada's workspace");
    expect(list.keys).toHaveLength(1);
    expect(list.keys[0]).toMatchObject({
      name: "Shop",
      publicKey: created.publicKey,
      secretHint: created.secretKey.slice(-4),
    });
    expect(JSON.stringify(list)).not.toContain(created.secretKey);

    await caller.revoke({ id: created.id });
    expect((await caller.list()).keys).toEqual([]);
    await expect(caller.revoke({ id: created.id })).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
  });

  it("lets members read but only owners and admins change keys", async () => {
    const owner = await createPerson("Bea");
    const member = await createPerson("Carl");
    const workspace = await createWorkspace(owner);
    await identityPeople.addTestMember(workspace.id, member.id, "member");
    const key = await callerFor(owner, workspace.id).create({
      name: "Blog",
      products: ["analytics"],
    });

    const asMember = callerFor(member, workspace.id);
    const list = await asMember.list();
    expect(list.canManage).toBe(false);
    expect(list.keys.map((row) => row.id)).toEqual([key.id]);
    await expect(
      asMember.create({ name: "Mine", products: ["errors"] }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(asMember.revoke({ id: key.id })).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
  });

  it("keeps keys inside their workspace", async () => {
    const dan = await createPerson("Dan");
    const eve = await createPerson("Eve");
    const dans = await createWorkspace(dan);
    const eves = await createWorkspace(eve);
    const key = await callerFor(dan, dans.id).create({
      name: "Dan's site",
      products: ["errors"],
    });

    await expect(callerFor(eve, dans.id).list()).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
    await expect(callerFor(eve, null).list()).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
    const asEve = callerFor(eve, eves.id);
    expect((await asEve.list()).keys).toEqual([]);
    await expect(asEve.revoke({ id: key.id })).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
  });
});
