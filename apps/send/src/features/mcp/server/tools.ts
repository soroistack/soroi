import type { DomainView } from "~/features/domains/server/service";
import type { EmailListItem } from "~/features/emails/server/service";
import type { Actor } from "~/platform/actor";
import type { Db } from "~/platform/db";
import { TRPCError } from "@trpc/server";
import { z } from "zod/v4";
import {
  addDomain,
  checkDomain,
  listDomains,
} from "~/features/domains/server/service";
import { EMAIL_STATUSES } from "~/features/emails/email-status";
import { addressKey, normalizeDomain } from "~/features/emails/server/address";
import { getEmail, listEmails } from "~/features/emails/server/service";
import { sendingHealth } from "~/features/limits/server/pause";
import {
  addSuppression,
  listSuppressions,
  suppressedAmong,
} from "~/features/suppressions/server/service";

// The person and agent behind one MCP call, from Account's relay token.
export interface McpActor extends Actor {
  canWrite: boolean;
  clientName: string;
}

export interface ToolContext {
  db: Db;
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

function defineTool<TInput>(tool: McpTool<TInput>): McpTool<TInput> {
  return tool;
}

const emailLink = (ctx: ToolContext, id: string) =>
  `${ctx.baseUrl}/emails/${id}`;

function emailOut(ctx: ToolContext, item: EmailListItem) {
  return {
    id: item.id,
    status: item.status,
    from: item.from,
    to: item.to,
    subject: item.subject,
    createdAt: item.createdAt.toISOString(),
    ...(item.scheduledAt
      ? { scheduledAt: item.scheduledAt.toISOString() }
      : {}),
    ...(item.lastError ? { error: item.lastError } : {}),
    url: emailLink(ctx, item.id),
  };
}

function domainOut(ctx: ToolContext, item: DomainView) {
  return {
    name: item.name,
    canSend: Boolean(item.confirmedAt),
    checkedAt: item.checkedAt?.toISOString() ?? null,
    records: item.records,
    ...(item.receiving ? { receiving: item.receiving } : {}),
    url: `${ctx.baseUrl}/domains/${item.id}`,
  };
}

const domainName = z
  .string()
  .max(300)
  .describe("The domain, like example.com or mail.example.com");

export const tools: McpTool[] = [
  defineTool({
    name: "list_emails",
    title: "List e-mails",
    description:
      "Lists the e-mails the workspace's apps sent, newest first, with their status. For one person, pass their address as query. Also says how many e-mails bounced or were reported in the last 30 days, and which domains are paused.",
    write: false,
    input: z.object({
      query: z
        .string()
        .max(200)
        .optional()
        .describe(
          "Words in the subject, or an address of the sender or a recipient",
        ),
      status: z.enum(EMAIL_STATUSES).optional(),
      limit: z.number().int().min(1).max(200).optional(),
    }),
    async run(ctx, input) {
      const { workspaceId } = ctx.actor;
      const [{ emails, more }, health] = await Promise.all([
        listEmails(ctx.db, workspaceId, input),
        sendingHealth(ctx.db, workspaceId),
      ]);
      return {
        text: `${emails.length} e-mails${more ? ", and there are more" : ""}. ${ctx.baseUrl}/emails`,
        data: {
          last30Days: health,
          emails: emails.map((item) => emailOut(ctx, item)),
        },
      };
    },
  }),
  defineTool({
    name: "get_email",
    title: "Read an e-mail's history",
    description:
      "Shows what happened to one e-mail: every event with the answer of the receiving server, and which recipients are on the suppression list. Use it to answer why an e-mail did not arrive. The body is not included, because it can hold sign-in links; the person can open it at the url.",
    write: false,
    input: z.object({ id: z.uuid().describe("The id from list_emails") }),
    async run(ctx, input) {
      const found = await getEmail(ctx.db, ctx.actor, input.id);
      const people = [...found.to, ...found.cc, ...found.bcc];
      const suppressed = await suppressedAmong(
        ctx.db,
        ctx.actor.workspaceId,
        people,
      );
      return {
        text: `"${found.subject}" is ${found.status}. ${emailLink(ctx, found.id)}`,
        data: {
          ...emailOut(ctx, found),
          cc: found.cc,
          bcc: found.bcc,
          tags: found.tags,
          apiKey: found.keyName,
          sentAt: found.sentAt?.toISOString() ?? null,
          nextAttemptAt: found.nextAttemptAt?.toISOString() ?? null,
          events: found.events.map((event) => ({
            type: event.type,
            recipient: event.recipient || null,
            at: event.happenedAt.toISOString(),
            ...event.detail,
          })),
          suppressedRecipients: people.flatMap((person) => {
            const reason = suppressed.get(addressKey(person));
            return reason ? [{ address: addressKey(person), reason }] : [];
          }),
        },
      };
    },
  }),
  defineTool({
    name: "list_domains",
    title: "List sending domains",
    description:
      "Lists the workspace's domains with the DNS records to set and the state of each record: found, pending or failed. canSend is true when the domain is confirmed. receiving is the optional MX record for apps that take e-mail in: any free subdomain works, never the domain itself when it has mailboxes. The app also needs a webhook with the event Received.",
    write: false,
    input: z.object({}),
    async run(ctx) {
      const domains = await listDomains(ctx.db, ctx.actor);
      return {
        text: `${domains.length} domains. ${ctx.baseUrl}/domains`,
        data: { domains: domains.map((item) => domainOut(ctx, item)) },
      };
    },
  }),
  defineTool({
    name: "add_domain",
    title: "Add a sending domain",
    description:
      "Adds a domain and returns the DNS records to set. Set them where the domain's DNS is hosted, then call check_domain. Ask the user before you change DNS. Keep an existing _dmarc record as it is. Only owners and admins can do this.",
    write: true,
    input: z.object({ name: domainName }),
    async run(ctx, input) {
      const added = await addDomain(ctx.db, ctx.actor, input.name);
      return {
        text: `Added ${added.name}. Set its DNS records, then check it.`,
        data: domainOut(ctx, added),
      };
    },
  }),
  defineTool({
    name: "check_domain",
    title: "Check a domain's DNS",
    description:
      "Reads the DNS records of a domain again and confirms it when the required ones are there. New records can take from minutes to a day to show.",
    write: true,
    input: z.object({ name: domainName }),
    async run(ctx, input) {
      const name = normalizeDomain(input.name);
      const domains = await listDomains(ctx.db, ctx.actor);
      const found = domains.find((item) => item.name === name);
      if (!found) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: `${input.name} is not in the list. Add it with add_domain.`,
        });
      }
      const checked = await checkDomain(ctx.db, ctx.actor, found.id);
      return {
        text: checked.confirmedAt
          ? `${checked.name} is confirmed. Apps can send from it.`
          : `${checked.name} still waits for its required records.`,
        data: domainOut(ctx, checked),
      };
    },
  }),
  defineTool({
    name: "list_suppressions",
    title: "List blocked addresses",
    description:
      "Lists the addresses that get no e-mail from this workspace, because they bounced, reported an e-mail as spam, or were blocked by hand.",
    write: false,
    input: z.object({
      query: z.string().max(200).optional().describe("Part of an address"),
    }),
    async run(ctx, input) {
      const rows = await listSuppressions(ctx.db, ctx.actor, input.query);
      return {
        text: `${rows.length} addresses. ${ctx.baseUrl}/suppression`,
        data: {
          addresses: rows.map((row) => ({
            address: row.address,
            reason: row.reason,
            since: row.createdAt.toISOString(),
            ...(row.emailId ? { email: emailLink(ctx, row.emailId) } : {}),
          })),
        },
      };
    },
  }),
  defineTool({
    name: "suppress_address",
    title: "Block an address",
    description:
      "Stops all e-mail from this workspace to one address. A person can take it off the list in the app. Only owners and admins can do this.",
    write: true,
    input: z.object({ address: z.string().max(320) }),
    async run(ctx, input) {
      const address = await addSuppression(ctx.db, ctx.actor, input.address);
      return { text: `${address} gets no more e-mail from this workspace.` };
    },
  }),
];
