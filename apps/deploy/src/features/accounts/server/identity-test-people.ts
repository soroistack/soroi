import { randomUUID } from "node:crypto";
import type { DbOrTx } from "~/platform/db";
import { createAuth, pg } from "@soroi/auth";
import { and, eq, inArray } from "drizzle-orm";
import {
  closeIdentityConnection,
  identityDb,
  useIdentityDatabase,
} from "~/features/accounts/server/identity-db";
import {
  IdentityMember,
  IdentityUser,
  IdentityWorkspace,
} from "~/features/accounts/server/identity-tables";
import { identityQuery } from "~/features/accounts/server/service";
import { enableWorkspace } from "~/features/workspaces/server/service";

// For database tests only. Soroi Account owns the "auth" schema; tests keep it in the test
// database (TEST_DATABASE_URL) and create people and workspaces in it directly.

let ready: Promise<unknown> | null = null;

// Points the identity connection at the test database and creates the "auth" schema with
// @soroi/auth's own migrations, once per test file. Every helper below calls it first.
function prepareIdentity() {
  ready ??= (async () => {
    // oxlint-disable-next-line no-restricted-properties -- test-only helper, read like the db tests read it
    const databaseUrl = process.env.TEST_DATABASE_URL;
    if (!databaseUrl) throw new Error("TEST_DATABASE_URL is not set.");
    const { pool } = await useIdentityDatabase(databaseUrl);
    await createAuth({
      url: "http://localhost:3000",
      secret: "test-identity-secret-test-identity-secret",
      db: pg(pool),
      methods: [],
      workspaces: { roles: ["owner", "admin", "member"] },
      migrate: "manual",
    }).migrate();
    await pool.query(`
      create schema if not exists billing;
      create table if not exists billing.accounts (
        workspace_id uuid primary key,
        card_status text not null default 'none',
        past_due_since timestamptz
      );
      create table if not exists billing.invoices (
        id uuid primary key default gen_random_uuid(),
        workspace_id uuid not null,
        month text,
        app text,
        status text not null,
        net_cents integer not null,
        paid_at timestamptz
      )`);
  })();
  return ready;
}

export async function createTestPerson(
  input: {
    id?: string;
    name?: string;
    email?: string;
    verified?: boolean;
  } = {},
) {
  const id = input.id ?? randomUUID();
  const person = {
    id,
    name: input.name ?? "Test Person",
    email: (input.email ?? `${id}@example.test`).toLowerCase(),
    emailVerified: input.verified ?? true,
  };
  await prepareIdentity();
  const db = await identityDb();
  await db.insert(IdentityUser).values({
    id,
    email: person.email,
    name: person.name,
    emailVerifiedAt: person.emailVerified ? new Date() : null,
    createdAt: new Date(),
  });
  return person;
}

export async function findTestPersonByEmail(email: string) {
  await prepareIdentity();
  const db = await identityDb();
  const [row] = await db
    .select({ id: IdentityUser.id })
    .from(IdentityUser)
    .where(eq(IdentityUser.email, email.toLowerCase()));
  return row ?? null;
}

export async function addTestMember(
  workspaceId: string,
  userId: string,
  role: "owner" | "admin" | "member" = "member",
) {
  await prepareIdentity();
  const db = await identityDb();
  await db
    .insert(IdentityMember)
    .values({ workspaceId, userId, role, createdAt: new Date() });
}

export async function removeTestMember(workspaceId: string, userId: string) {
  await prepareIdentity();
  const db = await identityDb();
  await db
    .delete(IdentityMember)
    .where(
      and(
        eq(IdentityMember.workspaceId, workspaceId),
        eq(IdentityMember.userId, userId),
      ),
    );
}

// A Soroi workspace owned by the person, without Deploy.
export async function createSoroiWorkspace(
  owner: { id: string; name: string },
  name = `${owner.name}'s workspace`,
) {
  const id = randomUUID();
  await prepareIdentity();
  const identity = await identityDb();
  await identity
    .insert(IdentityWorkspace)
    .values({ id, name, createdAt: new Date() });
  await addTestMember(id, owner.id, "owner");
  return { id, name };
}

// A Soroi workspace owned by the person, with Deploy enabled.
export async function createTestWorkspace(
  db: DbOrTx,
  owner: { id: string; name: string },
  name?: string,
) {
  const soroi = await createSoroiWorkspace(owner, name);
  return (await enableWorkspace(db, soroi)).workspace;
}

// A person with their own Deploy workspace: what most tests need.
export async function createTestMember(
  db: DbOrTx,
  input: { id?: string; name?: string; email?: string } = {},
) {
  const user = await createTestPerson(input);
  const workspace = await createTestWorkspace(db, user);
  return { user, workspace };
}

export async function setTestBillingAccount(
  workspaceId: string,
  input: {
    cardStatus?: "none" | "active" | "failed";
    pastDueSince?: Date | null;
  },
) {
  await prepareIdentity();
  await identityQuery(
    `insert into billing.accounts (workspace_id, card_status, past_due_since) values ($1, $2, $3)
     on conflict (workspace_id) do update set card_status = $2, past_due_since = $3`,
    [workspaceId, input.cardStatus ?? "active", input.pastDueSince ?? null],
  );
}

export async function addTestInvoice(input: {
  workspaceId: string;
  month?: string;
  app?: string;
  status: "open" | "paid" | "failed" | "refunded";
  netCents: number;
  paidAt?: Date;
}) {
  await prepareIdentity();
  await identityQuery(
    `insert into billing.invoices (workspace_id, month, app, status, net_cents, paid_at)
     values ($1, $2, $3, $4, $5, $6)`,
    [
      input.workspaceId,
      input.month ?? null,
      input.app ?? null,
      input.status,
      input.netCents,
      input.paidAt ?? null,
    ],
  );
}

// Removes the people and Soroi workspaces. Deploy's own rows are each test's to delete.
export async function deleteTestIdentity(args: {
  userIds?: string[];
  workspaceIds?: string[];
}) {
  await prepareIdentity();
  const db = await identityDb();
  if (args.workspaceIds?.length) {
    for (const table of ["accounts", "invoices"]) {
      await identityQuery(
        `delete from billing.${table} where workspace_id = any($1::uuid[])`,
        [args.workspaceIds],
      );
    }
    await db
      .delete(IdentityWorkspace)
      .where(inArray(IdentityWorkspace.id, args.workspaceIds));
  }
  if (args.userIds?.length) {
    await db.delete(IdentityUser).where(inArray(IdentityUser.id, args.userIds));
  }
}

export async function closeTestIdentity() {
  ready = null;
  await closeIdentityConnection();
}
