import { randomUUID } from "node:crypto";
import type { ItemData, ItemKind } from "@soroi/secrets-crypto";
import type { VaultAccess } from "~/features/e2e/server/vault-access";
import type { RelayTool } from "~/features/relay/relay-types";
import type { DbOrTx } from "~/platform/db";
import { fromB64url, sealItemToInbox } from "@soroi/secrets-crypto";
import { and, asc, eq, inArray } from "drizzle-orm";
import { z } from "zod/v4";
import { pushItems } from "~/features/e2e/server/push";
import { accessibleVaults } from "~/features/e2e/server/vault-access";
import { ITEM_KIND_LIST, ITEM_KINDS } from "~/features/items/item-kinds";
import { cleanFoundItems, type FoundItem } from "~/features/mcp/found-items";
import { ask } from "~/features/relay/server/relay-hub";
import { KINDS } from "~/features/secrets/secret-kinds";
import { secret, vaultKey } from "~/platform/schema";

// The person and agent behind one MCP call, from Account's relay token.
export interface McpActor {
  userId: string;
  workspaceId: string;
  canWrite: boolean;
  // One agent connection of the person. Its writes are stored as "agent:<connectionId>".
  connectionId: string;
  clientName: string;
}

export interface ToolContext {
  db: DbOrTx;
  actor: McpActor;
  baseUrl: string;
  relay?: typeof ask;
}

export interface ToolOutput {
  text: string;
  data?: unknown;
  isError?: boolean;
}

// Method syntax keeps the input parameter bivariant, so typed tools fit in one list.
export interface McpTool<TInput = unknown> {
  name: string;
  title: string;
  description: string;
  write: boolean;
  input: z.ZodType<TInput>;
  run(ctx: ToolContext, input: TInput): Promise<ToolOutput>;
}

function defineTool<TInput>(tool: McpTool<TInput>) {
  return tool as McpTool;
}

const fail = (text: string): ToolOutput => ({ isError: true, text });

const vaultUrl = (ctx: ToolContext, vault: VaultAccess) =>
  vault.project.kind === "personal"
    ? `${ctx.baseUrl}/personal`
    : `${ctx.baseUrl}/p/${vault.project.id}`;

const vaultName = (vault: VaultAccess) =>
  vault.project.kind === "personal" ? "Personal" : vault.project.name;

const source = (ctx: ToolContext) => `agent:${ctx.actor.connectionId}`;

async function vaultByRef(ctx: ToolContext, ref: string) {
  const vaults = await accessibleVaults(
    ctx.db,
    ctx.actor.userId,
    ctx.actor.workspaceId,
  );
  const wanted = ref.trim().toLowerCase();
  return (
    vaults.find((vault) => vault.project.id === ref.trim()) ??
    vaults.find((vault) => vaultName(vault).toLowerCase() === wanted)
  );
}

const noVault = (ref: string) =>
  fail(
    `No vault "${ref}" that you can open. Call list_vaults. An admin gives access in Secrets.`,
  );

const serverSealed = (ctx: ToolContext, vault: VaultAccess) =>
  fail(
    `${vaultName(vault)} is not end-to-end encrypted yet. A member moves it in Secrets first: ${vaultUrl(ctx, vault)}`,
  );

async function relay(
  ctx: ToolContext,
  tool: RelayTool,
  input: Record<string, unknown>,
) {
  return (ctx.relay ?? ask)({
    userId: ctx.actor.userId,
    workspaceId: ctx.actor.workspaceId,
    tool,
    input,
    agent: ctx.actor.clientName,
    source: source(ctx),
  });
}

// Projects still sealed by the server have plain names, so they are searched here.
async function findServerSealed(
  ctx: ToolContext,
  vaults: VaultAccess[],
  query: string,
): Promise<FoundItem[]> {
  if (vaults.length === 0) return [];
  const rows = await ctx.db
    .select()
    .from(secret)
    .where(
      inArray(
        secret.projectId,
        vaults.map((vault) => vault.project.id),
      ),
    )
    .orderBy(asc(secret.name));
  const wanted = query.trim().toLowerCase();
  return rows
    .filter(
      (row) =>
        !wanted ||
        [row.name, row.url ?? "", row.username ?? ""].some((text) =>
          text.toLowerCase().includes(wanted),
        ),
    )
    .map((row) => {
      const vault = vaults.find((item) => item.project.id === row.projectId)!;
      return {
        id: row.id,
        vault: vaultName(vault),
        name: row.name,
        kind: row.kind,
        sites: row.url ? [row.url] : [],
        username: row.username ?? "",
        fields: KINDS[row.kind].hidden.map((field) => field.key),
        ref: `secret://${vaultName(vault)}/${row.name}`,
        endToEnd: false,
      };
    });
}

const vaultRef = z.string().min(1).describe("Vault name or id.");
const itemRef = z.string().min(1).describe("Item name or id.");

const fieldsHelp = ITEM_KIND_LIST.map(
  (kind) => `${kind}: ${ITEM_KINDS[kind].field.id}`,
).join(", ");

export const tools: McpTool[] = [
  defineTool({
    name: "list_vaults",
    title: "List vaults",
    description:
      "Lists the vaults the person can open: their personal vault and the team vaults of this workspace.",
    write: false,
    input: z.object({}),
    run: async (ctx) => {
      const vaults = await accessibleVaults(
        ctx.db,
        ctx.actor.userId,
        ctx.actor.workspaceId,
      );
      if (vaults.length === 0) {
        return { text: "No vaults you can open." };
      }
      return {
        text: `${vaults.length} vault${vaults.length === 1 ? "" : "s"}.`,
        data: vaults
          .map((vault) => ({
            id: vault.project.id,
            name: vaultName(vault),
            kind: vault.project.kind,
            canEdit: vault.canEdit,
            endToEnd: vault.project.keyVersion !== null,
            url: vaultUrl(ctx, vault),
          }))
          .sort((a, b) => a.name.localeCompare(b.name)),
      };
    },
  }),
  defineTool({
    name: "find_items",
    title: "Find items",
    description:
      "Finds items by name, site or username. Returns names, kinds, sites, field ids and secret:// references, never values. Put the references in .env files and run the command with `soroi-secrets run -- <command>`, which fills in the values. Names are end-to-end encrypted, so one of the person's devices with Secrets unlocked answers.",
    write: false,
    input: z.object({
      query: z
        .string()
        .max(200)
        .default("")
        .describe("Words in the name, site or username. Empty lists all."),
      vault: vaultRef.optional(),
    }),
    run: async (ctx, input) => {
      let vaults = await accessibleVaults(
        ctx.db,
        ctx.actor.userId,
        ctx.actor.workspaceId,
      );
      if (input.vault) {
        const one = await vaultByRef(ctx, input.vault);
        if (!one) return noVault(input.vault);
        vaults = [one];
      }
      const sealed = vaults.filter((vault) => vault.project.keyVersion === null);
      const endToEnd = vaults.filter(
        (vault) => vault.project.keyVersion !== null,
      );
      const found = await findServerSealed(ctx, sealed, input.query);
      let note = "";
      if (endToEnd.length > 0) {
        const answer = await relay(ctx, "find_items", {
          query: input.query,
          vaultIds: endToEnd.map((vault) => vault.project.id),
        });
        if (answer.ok) {
          found.push(...cleanFoundItems(answer.output));
        } else {
          note = ` End-to-end vaults were not searched: ${answer.error}`;
        }
      }
      return {
        text: `${found.length} item${found.length === 1 ? "" : "s"}.${note}`,
        data: found.length === 0 ? undefined : found,
        isError: found.length === 0 && note !== "" ? true : undefined,
      };
    },
  }),
  defineTool({
    name: "save_item",
    title: "Save an item",
    description: `Adds an item to a vault, or changes one when "item" names it. The value goes in fields under the kind's field id (${fieldsHelp}); other ids add more fields. When changing, fields you leave out keep their value. Every change is a new version: the person can restore old ones, and undo_changes reverts this agent's changes. Changing an existing item needs one of the person's devices online.`,
    write: true,
    input: z.object({
      vault: vaultRef,
      item: itemRef.optional().describe("The item to change. Leave out to add."),
      kind: z.enum(ITEM_KIND_LIST).optional(),
      name: z.string().trim().min(1).max(120).optional(),
      url: z.string().trim().max(500).optional(),
      username: z.string().trim().max(200).optional(),
      fields: z
        .record(z.string().regex(/^[\w-]{1,40}$/), z.string().max(20_000))
        .default({}),
      notes: z.string().max(20_000).optional(),
    }),
    run: async (ctx, input) => {
      const vault = await vaultByRef(ctx, input.vault);
      if (!vault) return noVault(input.vault);
      if (!vault.canEdit) {
        return fail(`You can read ${vaultName(vault)}, but not change it.`);
      }
      if (vault.project.keyVersion === null) return serverSealed(ctx, vault);
      if (input.item) {
        const answer = await relay(ctx, "save_item", {
          vaultId: vault.project.id,
          item: input.item,
          kind: input.kind,
          name: input.name,
          url: input.url,
          username: input.username,
          fields: input.fields,
          notes: input.notes,
        });
        return answer.ok
          ? { text: `Changed ${input.item} in ${vaultName(vault)}.` }
          : fail(answer.error);
      }
      if (!input.kind || !input.name) {
        return fail("A new item needs a kind and a name.");
      }
      return addItem(ctx, vault, { ...input, kind: input.kind, name: input.name });
    },
  }),
  defineTool({
    name: "trash_item",
    title: "Move an item to the trash",
    description:
      "Moves an item to the trash. The person approves it on one of their devices. Items stay restorable in the trash for 30 days.",
    write: true,
    input: z.object({ vault: vaultRef, item: itemRef }),
    run: async (ctx, input) => {
      const vault = await vaultByRef(ctx, input.vault);
      if (!vault) return noVault(input.vault);
      if (vault.project.keyVersion === null) return serverSealed(ctx, vault);
      const answer = await relay(ctx, "trash_item", {
        vaultId: vault.project.id,
        item: input.item,
      });
      return answer.ok
        ? { text: `Moved ${input.item} to the trash.` }
        : fail(answer.error);
    },
  }),
  defineTool({
    name: "undo_changes",
    title: "Undo this agent's changes",
    description:
      "Restores every item this agent added, changed or trashed in the last hours to how it was before. The person approves it on one of their devices.",
    write: true,
    input: z.object({
      hours: z.number().int().min(1).max(168).default(24),
    }),
    run: async (ctx, input) => {
      const answer = await relay(ctx, "undo_changes", { hours: input.hours });
      if (!answer.ok) return fail(answer.error);
      const restored = (answer.output as { restored?: unknown })?.restored;
      return {
        text: `Restored ${typeof restored === "number" ? restored : 0} item(s).`,
      };
    },
  }),
];

// A new item needs no device: the server seals it to the vault's inbox key, which only members can open.
async function addItem(
  ctx: ToolContext,
  vault: VaultAccess,
  input: {
    kind: ItemKind;
    name: string;
    url?: string;
    username?: string;
    fields: Record<string, string>;
    notes?: string;
  },
) {
  const keyVersion = vault.project.keyVersion!;
  const [key] = await ctx.db
    .select({ inboxPublic: vaultKey.inboxPublic })
    .from(vaultKey)
    .where(
      and(
        eq(vaultKey.projectId, vault.project.id),
        eq(vaultKey.keyVersion, keyVersion),
      ),
    );
  if (!key) return fail("The vault has no key yet. Open it in Secrets once.");
  const main = ITEM_KINDS[input.kind].field;
  const data: ItemData = {
    kind: input.kind,
    name: input.name,
    urls: input.url ? [input.url] : [],
    username: input.username ?? "",
    fields: Object.entries(input.fields).map(([id, value]) => ({
      id,
      label: id === main.id ? main.label : id,
      type: "secret",
      value,
    })),
    notes: input.notes ?? "",
    tags: [],
  };
  const itemId = randomUUID();
  const { results } = await pushItems(ctx.db, {
    userId: ctx.actor.userId,
    workspaceId: ctx.actor.workspaceId,
    ip: null,
    source: source(ctx),
    items: [
      {
        id: itemId,
        vaultId: vault.project.id,
        baseVersion: 0,
        keyVersion,
        blob: sealItemToInbox(
          fromB64url(key.inboxPublic),
          { vaultId: vault.project.id, itemId, version: 1 },
          data,
        ),
        valueChanged: true,
        deleted: false,
      },
    ],
  });
  const result = results[0]!;
  if (result.status !== "accepted") return fail(result.reason);
  return {
    text: `Added ${input.name} to ${vaultName(vault)}. Use secret://${vaultName(vault)}/${input.name}/${main.id} in .env files.`,
    data: { id: itemId },
  };
}
