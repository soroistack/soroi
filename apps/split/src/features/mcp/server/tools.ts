import type { GroupData } from "~/features/entries/server/service";
import type { Actor } from "~/features/groups/server/service";
import type { DbOrTx } from "~/platform/db";
import { z } from "zod/v4";
import { listActivity } from "~/features/activity/server/service";
import {
  deleteEntry,
  getGroup,
  saveEntry,
} from "~/features/entries/server/service";
import {
  addPerson,
  createGroup,
  listGroups,
} from "~/features/groups/server/service";
import { invitePerson } from "~/features/invites/server/service";
import {
  amountText,
  CURRENCIES,
  currencyDigits,
} from "~/features/money/amount";
import { SPLIT_MODES } from "~/features/money/split";

// The person and agent behind one MCP call, from Account's relay token.
export interface McpActor extends Actor {
  canWrite: boolean;
}

export interface ToolContext {
  db: DbOrTx;
  actor: McpActor;
  baseUrl: string;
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
const groupUrl = (ctx: ToolContext, id: string) => `${ctx.baseUrl}/g/${id}`;
const today = () => new Date().toISOString().slice(0, 10);

const groupRef = z.string().min(1).describe("The group id, or its exact name.");
const amountSchema = z
  .number()
  .positive()
  .max(1_000_000_000)
  .describe("In the group's currency, like 12.5.");

async function findGroup(ctx: ToolContext, ref: string) {
  const groups = await listGroups(ctx.db, ctx.actor);
  const wanted = ref.trim().toLowerCase();
  return (
    groups.find((row) => row.id === ref.trim()) ??
    groups.find((row) => row.name.toLowerCase() === wanted)
  );
}

async function loadGroup(ctx: ToolContext, ref: string) {
  const found = await findGroup(ctx, ref);
  if (!found) return null;
  return getGroup(ctx.db, ctx.actor, found.id);
}

// Names match without case. "me" is the person linked to the caller.
function personByName(data: GroupData, name: string) {
  const wanted = name.trim().toLowerCase();
  if (wanted === "me") return data.people.find((item) => item.isYou);
  return data.people.find((item) => item.name.toLowerCase() === wanted);
}

function toMinor(value: number, currency: string) {
  return Math.round(value * 10 ** currencyDigits(currency));
}

function money(minor: number, currency: string) {
  return `${amountText(minor, currency)} ${currency}`;
}

function summary(data: GroupData) {
  const name = new Map(data.people.map((item) => [item.id, item.name]));
  return {
    currency: data.currency,
    people: data.people.map((item) => ({
      name: item.name,
      isYou: item.isYou,
      linked: item.userId !== null,
    })),
    balances: data.balances.map((item) => ({
      name: name.get(item.personId),
      net: money(item.net, data.currency),
    })),
    settleUp: data.plan.map((item) => ({
      from: name.get(item.from),
      to: name.get(item.to),
      amount: money(item.amount, data.currency),
    })),
  };
}

export const tools: McpTool[] = [
  defineTool({
    name: "list_groups",
    title: "List groups",
    description:
      "Lists the expense groups of the workspace, last changed first, with the caller's own balance where they are in the group.",
    write: false,
    input: z.object({}),
    run: async (ctx) => {
      const groups = await listGroups(ctx.db, ctx.actor);
      return {
        text: `${groups.length} group${groups.length === 1 ? "" : "s"}.`,
        data: groups.map((row) => ({
          id: row.id,
          name: row.name,
          currency: row.currency,
          people: row.people.map((item) => item.name),
          yourBalance:
            row.myNet === null ? null : money(row.myNet, row.currency),
          url: groupUrl(ctx, row.id),
        })),
      };
    },
  }),
  defineTool({
    name: "read_group",
    title: "Read group",
    description:
      "Reads a group: people, balances (positive: the group owes them), the fewest payments that settle everyone, and the latest entries.",
    write: false,
    input: z.object({
      group: groupRef,
      limit: z
        .number()
        .int()
        .min(0)
        .max(500)
        .default(50)
        .describe("How many entries, newest first."),
    }),
    run: async (ctx, input) => {
      const data = await loadGroup(ctx, input.group);
      if (!data) return fail(`No group "${input.group}". Call list_groups.`);
      const name = new Map(data.people.map((item) => [item.id, item.name]));
      return {
        text: `"${data.name}". Open ${groupUrl(ctx, data.id)}`,
        data: {
          ...summary(data),
          entries: data.entries.slice(0, input.limit).map((item) => ({
            id: item.id,
            kind: item.kind,
            title: item.title,
            day: item.day,
            amount: money(item.amount, data.currency),
            split: item.splitMode,
            paidBy: item.shares
              .filter((row) => row.paid > 0)
              .map(
                (row) =>
                  `${name.get(row.personId)} ${amountText(row.paid, data.currency)}`,
              ),
            owedBy: item.shares
              .filter((row) => row.owed > 0)
              .map(
                (row) =>
                  `${name.get(row.personId)} ${amountText(row.owed, data.currency)}`,
              ),
          })),
        },
      };
    },
  }),
  defineTool({
    name: "read_activity",
    title: "Read activity",
    description:
      "Reads the activity log, newest first: who added, edited, deleted or brought back an entry, and changes to groups and people. Edits list what changed. Changes made over MCP name the agent.",
    write: false,
    input: z.object({
      group: groupRef.optional().describe("Default: every group."),
      limit: z.number().int().min(1).max(200).default(30),
    }),
    run: async (ctx, input) => {
      let groupId: string | undefined;
      if (input.group) {
        const found = await findGroup(ctx, input.group);
        if (!found) return fail(`No group "${input.group}". Call list_groups.`);
        groupId = found.id;
      }
      const page = await listActivity(ctx.db, ctx.actor, {
        groupId,
        limit: input.limit,
      });
      return {
        text: `${page.items.length} change${page.items.length === 1 ? "" : "s"}.`,
        data: page.items.map((item) => ({
          at: item.createdAt.toISOString(),
          group: item.groupName,
          who: item.via ? `${item.actorName} via ${item.via}` : item.actorName,
          did: item.text,
          changes: item.changes,
          entryId: item.entryId,
        })),
      };
    },
  }),
  defineTool({
    name: "create_group",
    title: "Create group",
    description:
      'Creates a group. People are names; "me" adds the caller as a linked person.',
    write: true,
    input: z.object({
      name: z.string().trim().min(1).max(120),
      currency: z.enum(CURRENCIES).default("EUR"),
      people: z.array(z.string().trim().min(1).max(80)).max(50),
    }),
    run: async (ctx, input) => {
      const people = input.people.map((item) =>
        item.toLowerCase() === "me"
          ? { name: "Me", userId: ctx.actor.userId }
          : { name: item },
      );
      const made = await createGroup(ctx.db, ctx.actor, {
        name: input.name,
        currency: input.currency,
        people,
      });
      return {
        text: `Created "${input.name}". Open ${groupUrl(ctx, made.id)}`,
        data: { id: made.id },
      };
    },
  }),
  defineTool({
    name: "add_person",
    title: "Add person",
    description:
      "Adds a person to a group by name, or by e-mail. With an e-mail, Split links a workspace member, or e-mails an invite to join the workspace (owners and admins only).",
    write: true,
    input: z.object({
      group: groupRef,
      name: z.string().trim().min(1).max(80).optional(),
      email: z.email().max(254).optional(),
    }),
    run: async (ctx, input) => {
      const found = await findGroup(ctx, input.group);
      if (!found) return fail(`No group "${input.group}". Call list_groups.`);
      if (input.email) {
        const made = await invitePerson(ctx.db, ctx.actor, found.id, {
          email: input.email,
          name: input.name,
        });
        const how = {
          linked: "They are a workspace member, so Split linked them.",
          sent: "Split e-mailed them an invite to the workspace.",
          email_off: "E-mail is not set up yet, so no invite went out.",
        }[made.invite];
        return { text: `Added ${input.email} to "${found.name}". ${how}` };
      }
      if (!input.name) return fail("Give a name or an e-mail.");
      await addPerson(ctx.db, ctx.actor, found.id, { name: input.name });
      return { text: `Added ${input.name} to "${found.name}".` };
    },
  }),
  defineTool({
    name: "add_expense",
    title: "Add expense",
    description:
      'Adds an expense. paidBy is one name, or several names with amounts. split: "equal" among names (default: everyone), or "exact" amounts, "percent" or "shares" per name. Names match the group\'s people; "me" is the caller.',
    write: true,
    input: z.object({
      group: groupRef,
      title: z.string().trim().min(1).max(200),
      amount: amountSchema,
      day: z.iso.date().optional().describe("Default: today."),
      paidBy: z.union([z.string(), z.record(z.string(), amountSchema)]),
      split: z.enum(SPLIT_MODES).default("equal"),
      among: z
        .array(z.string())
        .optional()
        .describe('For "equal": the names. Default: everyone in the group.'),
      values: z
        .record(z.string(), z.number().min(0))
        .optional()
        .describe(
          'For "exact" (amounts), "percent" or "shares": a value per name.',
        ),
      note: z.string().max(2000).optional(),
    }),
    run: async (ctx, input) => {
      const data = await loadGroup(ctx, input.group);
      if (!data) return fail(`No group "${input.group}". Call list_groups.`);
      const missing: string[] = [];
      const idOf = (name: string) => {
        const found = personByName(data, name);
        if (!found) missing.push(name);
        return found?.id ?? "";
      };
      const amount = toMinor(input.amount, data.currency);
      const payers =
        typeof input.paidBy === "string"
          ? [{ personId: idOf(input.paidBy), paid: amount }]
          : Object.entries(input.paidBy).map(([name, value]) => ({
              personId: idOf(name),
              paid: toMinor(value, data.currency),
            }));
      let parts;
      if (input.split === "equal") {
        const names = input.among ?? data.people.map((item) => item.name);
        parts = names.map((name) => ({ personId: idOf(name), value: 1 }));
      } else {
        if (!input.values)
          return fail(`Give values per name for the "${input.split}" split.`);
        parts = Object.entries(input.values).map(([name, value]) => ({
          personId: idOf(name),
          value:
            input.split === "exact" ? toMinor(value, data.currency) : value,
        }));
      }
      if (missing.length)
        return fail(
          `Not in the group: ${missing.join(", ")}. People: ${data.people.map((item) => item.name).join(", ")}.`,
        );
      const saved = await saveEntry(ctx.db, ctx.actor, {
        groupId: data.id,
        kind: "expense",
        title: input.title,
        amount,
        day: input.day ?? today(),
        note: input.note,
        payers,
        split: { mode: input.split, parts },
      });
      const after = await getGroup(ctx.db, ctx.actor, data.id);
      return {
        text: `Added "${input.title}", ${money(amount, data.currency)}. Open ${groupUrl(ctx, data.id)}`,
        data: { id: saved.id, ...summary(after) },
      };
    },
  }),
  defineTool({
    name: "record_payment",
    title: "Record payment",
    description:
      "Records that one person paid another back, which moves their balances toward zero.",
    write: true,
    input: z.object({
      group: groupRef,
      from: z.string().describe('Who paid. "me" is the caller.'),
      to: z.string().describe("Who got the money."),
      amount: amountSchema,
      day: z.iso.date().optional().describe("Default: today."),
    }),
    run: async (ctx, input) => {
      const data = await loadGroup(ctx, input.group);
      if (!data) return fail(`No group "${input.group}". Call list_groups.`);
      const from = personByName(data, input.from);
      const to = personByName(data, input.to);
      if (!from || !to)
        return fail(
          `Not in the group: ${[!from && input.from, !to && input.to].filter(Boolean).join(", ")}.`,
        );
      const amount = toMinor(input.amount, data.currency);
      await saveEntry(ctx.db, ctx.actor, {
        groupId: data.id,
        kind: "payment",
        title: `${from.name} paid ${to.name}`,
        amount,
        day: input.day ?? today(),
        payers: [{ personId: from.id, paid: amount }],
        split: { mode: "exact", parts: [{ personId: to.id, value: amount }] },
      });
      const after = await getGroup(ctx.db, ctx.actor, data.id);
      return {
        text: `Recorded ${from.name} paid ${to.name} ${money(amount, data.currency)}.`,
        data: summary(after),
      };
    },
  }),
  defineTool({
    name: "delete_entry",
    title: "Delete entry",
    description:
      "Deletes an expense or payment by id (from read_group). People can undo it in the app.",
    write: true,
    input: z.object({ entryId: z.uuid() }),
    run: async (ctx, input) => {
      await deleteEntry(ctx.db, ctx.actor, input.entryId);
      return { text: "Deleted." };
    },
  }),
];
