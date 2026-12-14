import { createHash, randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { handleImport } from "~/features/documents/server/http";
import { auth } from "~/platform/auth";
import { db } from "~/platform/db";

// The import route reads its request through `withRequest`, so the TanStack adapter never runs.
// Vitest cannot load the adapter's optional router peer.
vi.mock("@soroi/auth/tanstack", () => ({
  tanstackStart: () => ({
    getRequest: () => {
      throw new Error("No TanStack request in tests.");
    },
    setCookie: () => {},
    redirect: () => {
      throw new Error("No redirects in tests.");
    },
    getIP: () => null,
  }),
}));

const userId = randomUUID();
const workspaceId = randomUUID();
const withSign = `fi_${randomUUID().replaceAll("-", "")}`;
const filesOnly = `fi_${randomUUID().replaceAll("-", "")}`;

const hash = (token: string) =>
  createHash("sha256").update(token).digest("hex");

async function addToken(token: string, scopes: string) {
  await db.execute(sql`insert into auth.api_tokens (id, user_id, workspace_id, name, prefix, scopes)
    values (${hash(token)}, ${userId}, ${workspaceId}, 'Files desktop', ${token.slice(0, 10)}, ${scopes})`);
}

function importRequest(authorization?: string) {
  const form = new FormData();
  form.set(
    "file",
    new File(["%PDF-1.7 test"], "Lease.pdf", { type: "application/pdf" }),
  );
  form.set("source", "burrow");
  return new Request("http://sign.soroi.localhost:3255/api/import", {
    method: "POST",
    body: form,
    headers: authorization ? { authorization } : {},
  });
}

beforeAll(async () => {
  await auth.migrate();
  await db.execute(
    sql`insert into auth.users (id, email, name) values (${userId}, ${`${userId}@soroi.test`}, 'Mari')`,
  );
  await db.execute(
    sql`insert into auth.workspaces (id, name) values (${workspaceId}, 'Test')`,
  );
  await db.execute(
    sql`insert into auth.members (workspace_id, user_id, role) values (${workspaceId}, ${userId}, 'owner')`,
  );
  await addToken(withSign, "files sign");
  await addToken(filesOnly, "files");
});

afterAll(async () => {
  await db.execute(
    sql`delete from sign.document where workspace_id = ${workspaceId}`,
  );
  await db.execute(sql`delete from auth.users where id = ${userId}`);
  await db.execute(sql`delete from auth.workspaces where id = ${workspaceId}`);
});

describe("import with a desktop token", () => {
  it("takes a file from a token with the sign scope", async () => {
    const response = await handleImport(importRequest(`Bearer ${withSign}`));
    expect(response.status).toBe(200);
    const body = (await response.json()) as { url: string };
    expect(body.url).toMatch(/\/d\/[\w-]+$/);
  });

  it("asks to connect again when the token has no sign scope", async () => {
    const response = await handleImport(importRequest(`Bearer ${filesOnly}`));
    expect(response.status).toBe(403);
  });

  it("refuses an unknown token", async () => {
    const response = await handleImport(importRequest("Bearer fi_nope"));
    expect(response.status).toBe(401);
  });
});
