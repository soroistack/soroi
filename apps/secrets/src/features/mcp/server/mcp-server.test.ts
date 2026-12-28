import { randomUUID } from "node:crypto";
import type { RelayClaims } from "@soroi/mcp";
import { signRelayToken } from "@soroi/mcp";
import {
  fromB64url,
  inboxKemSeed,
  kemPublicOf,
  newKey,
  newKeypair,
  openItem,
  sealInboxPrivate,
  toB64url,
} from "@soroi/secrets-crypto";
import { eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { activity } from "~/features/activity/server/schema";
import { handleMcpRequest } from "~/features/mcp/server/mcp-server";
import { listen, respond } from "~/features/relay/server/relay-hub";
import { db, pool } from "~/platform/db";
import { env } from "~/platform/env";
import { item, project, projectAccess, vaultKey } from "~/platform/schema";

// Account sends tools/list and tools/call as the first request, without initialize.
function rpc(method: string, params: Record<string, unknown>, token?: string) {
  return handleMcpRequest(
    new Request("http://secrets.soroi.localhost/mcp", {
      method: "POST",
      headers: {
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        "Content-Type": "application/json",
        Accept: "application/json, text/event-stream",
        "MCP-Protocol-Version": "2025-06-18",
      },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
    }),
  );
}

const ann = randomUUID();
const ben = randomUUID();
let workspaceId = "";
const vaultId = randomUUID();
const connectionId = randomUUID();
const sharedKey = newKey();
const inbox = {
  ...newKeypair(),
  kemSeed: inboxKemSeed(sharedKey, vaultId, 1),
};

function claims(
  userId: string,
  access: "read" | "write",
  app: "secrets" | "notes" = "secrets",
) {
  return {
    app,
    userId,
    workspaceId,
    access,
    connectionId,
    clientName: "Claude Code",
  } satisfies RelayClaims;
}

async function call(
  userId: string,
  name: string,
  args: Record<string, unknown>,
  access: "read" | "write" = "write",
) {
  const token = signRelayToken(env.AUTH_SECRET, claims(userId, access));
  const response = await rpc("tools/call", { name, arguments: args }, token);
  const body = (await response.json()) as {
    result?: { isError?: boolean; content: { text: string }[] };
    error?: { message: string };
  };
  return {
    isError: Boolean(body.error ?? body.result?.isError),
    text: body.result?.content[0]?.text ?? body.error?.message ?? "",
  };
}

async function toolNames(response: Response) {
  expect(response.status).toBe(200);
  const body = (await response.json()) as {
    result: { tools: { name: string }[] };
  };
  return body.result.tools.map((tool) => tool.name);
}

beforeAll(async () => {
  const [workspace] = await db
    .execute<{ id: string }>(
      sql`insert into auth.workspaces (name) values ('MCP test') returning id`,
    )
    .then((result) => result.rows);
  workspaceId = workspace!.id;
  await db.insert(project).values({
    id: vaultId,
    workspaceId,
    name: "Shop",
    createdBy: ann,
  });
  await db.insert(vaultKey).values({
    projectId: vaultId,
    keyVersion: 1,
    inboxPublic: toB64url(inbox.publicKey),
    inboxPrivate: sealInboxPrivate(sharedKey, vaultId, 1, inbox.privateKey),
    inboxKemPublic: toB64url(kemPublicOf(inbox.kemSeed)),
    createdBy: ann,
  });
  await db
    .insert(projectAccess)
    .values({ projectId: vaultId, userId: ann, canEdit: true, grantedBy: ann });
});

afterAll(async () => {
  await db.execute(sql`delete from auth.workspaces where name = 'MCP test'`);
  await db.delete(activity).where(eq(activity.workspaceId, workspaceId));
  await pool.end();
});

describe("MCP over the Soroi relay", () => {
  it("hides the write tools for read access and refuses other apps' tokens", async () => {
    const read = signRelayToken(env.AUTH_SECRET, claims(ann, "read"));
    const names = await toolNames(await rpc("tools/list", {}, read));
    expect(names.sort()).toEqual(["find_items", "list_vaults"]);
    expect((await rpc("tools/list", {})).status).toBe(401);
    const notes = signRelayToken(
      env.AUTH_SECRET,
      claims(ann, "write", "notes"),
    );
    expect((await rpc("tools/list", {}, notes)).status).toBe(401);
  });

  it("adds an item sealed to the vault's inbox, which the server cannot open", async () => {
    const added = await call(ann, "save_item", {
      vault: "shop",
      kind: "api_key",
      name: "Stripe",
      url: "https://stripe.com",
      fields: { key: "sk_test_1" },
    });
    expect(added.isError).toBe(false);
    expect(added.text).toContain("secret://Shop/Stripe/key");
    expect(added.text).not.toContain("sk_test_1");

    const [stored] = await db
      .select()
      .from(item)
      .where(eq(item.projectId, vaultId));
    expect(stored!.blob.startsWith("s2.")).toBe(true);
    expect(stored!.blob).not.toContain("sk_test_1");
    expect(stored!.source).toBe(`agent:${connectionId}`);
    // A member opens it with the inbox key from the vault.
    const data = openItem(
      { vaultKey: sharedKey, inbox: () => inbox },
      { vaultId, itemId: stored!.id, version: 1 },
      stored!.blob,
    );
    expect(data.fields).toEqual([
      { id: "key", label: "Key", type: "secret", value: "sk_test_1" },
    ]);
    expect(fromB64url(toB64url(inbox.publicKey))).toEqual(inbox.publicKey);
  });

  it("finds items through an online device, without values", async () => {
    const stop = listen(ann, {
      send: (event, data) => {
        if (event !== "request") return;
        const { requestId } = data as { requestId: string };
        respond(ann, requestId, {
          ok: true,
          output: {
            items: [
              {
                id: "i1",
                vault: "Shop",
                name: "Stripe",
                kind: "api_key",
                sites: ["https://stripe.com"],
                fields: [{ id: "key", value: "sk_test_1" }],
                value: "sk_test_1",
                ref: "secret://Shop/Stripe/key",
              },
            ],
          },
        });
      },
    });
    const found = await call(ann, "find_items", { query: "" }, "read");
    stop();
    expect(found.text).toContain('"name": "Stripe"');
    expect(found.text).toContain('"key"');
    expect(found.text).not.toContain("sk_test_1");
  });

  it("opens nothing for a member without a grant", async () => {
    expect((await call(ben, "list_vaults", {})).text).toBe(
      "No vaults you can open.",
    );
    const found = await call(ben, "find_items", { vault: "Shop" });
    expect(found.isError).toBe(true);
  });
});
