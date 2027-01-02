import type { NewsletterView } from "~/features/newsletters/server/service";
import type { Actor } from "~/platform/actor";
import type { Db } from "~/platform/db";
import { z } from "zod/v4";
import { countAudience } from "~/features/contacts/server/audience";
import { listTags } from "~/features/contacts/server/service";
import { DESIGN_GUIDE } from "~/features/mcp/server/design-guide";
import { oneLine } from "~/features/newsletters/one-line";
import { withoutMarks } from "~/features/newsletters/server/mail-html";
import {
  changeDraft,
  createNewsletter,
  getNewsletter,
  listNewsletters,
} from "~/features/newsletters/server/service";
import { getSettings } from "~/features/settings/server/service";

export interface McpActor extends Actor {
  canWrite: boolean;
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

const linkTo = (ctx: ToolContext, id: string) =>
  `${ctx.baseUrl}/newsletters/${id}`;

const timesOf = ({
  scheduledAt,
  startedAt,
}: Pick<NewsletterView, "scheduledAt" | "startedAt">) => ({
  scheduledAt: scheduledAt?.toISOString() ?? null,
  startedAt: startedAt?.toISOString() ?? null,
});

const newsletterId = z.uuid().describe("The id from list_newsletters");
const subject = oneLine.min(1).describe("The subject, under 50 characters");
const previewText = oneLine.describe(
  "The line inboxes show after the subject. Newsletters adds it to the mail",
);
const html = z
  .string()
  .min(1)
  .describe(
    "The whole mail as one HTML document, made by the rules of get_guide",
  );
const tags = z
  .array(z.string().min(1).max(40))
  .max(50)
  .describe(
    "Goes to contacts with one of these tags. Empty: to everybody who agreed to get mail. The person can change it before sending",
  );

async function checkTags(ctx: ToolContext, wanted: string[] = []) {
  const known = await listTags(ctx.db, ctx.actor);
  const unknown = wanted.filter((tag) => !known.includes(tag));
  return unknown.length
    ? `No contact has the tag ${unknown.join(", ")}. Known tags: ${known.join(", ") || "none"}.`
    : null;
}

export const tools: McpTool[] = [
  defineTool({
    name: "get_guide",
    title: "Read how to design a mail",
    description:
      "Read this before you create or redesign a newsletter. Gives the rules for the HTML, who the mail comes from, and the tags with how many people get mail.",
    write: false,
    input: z.object({}),
    async run({ db, actor }) {
      const [settings, known, everybody] = await Promise.all([
        getSettings(db, actor),
        listTags(db, actor),
        countAudience(db, actor.workspaceId, []),
      ]);
      const counts = await Promise.all(
        known.map((tag) => countAudience(db, actor.workspaceId, [tag])),
      );
      return {
        text: DESIGN_GUIDE,
        data: {
          from: {
            name: settings.fromName,
            address: settings.fromAddress,
            postalAddress: settings.postalAddress,
          },
          everybody: everybody.mailable,
          tags: known.map((tag, index) => ({
            tag,
            people: counts[index]!.mailable,
          })),
        },
      };
    },
  }),
  defineTool({
    name: "list_newsletters",
    title: "List newsletters",
    description:
      "Lists the newsletters of the workspace, the latest first, with their status and results.",
    write: false,
    input: z.object({}),
    async run(ctx) {
      const newsletters = await listNewsletters(ctx.db, ctx.actor);
      return {
        text: `${newsletters.length} newsletters. ${ctx.baseUrl}/newsletters`,
        data: {
          newsletters: newsletters.map((item) => ({
            id: item.id,
            subject: item.subject,
            status: item.status,
            ...timesOf(item),
            results: item.results,
            url: linkTo(ctx, item.id),
          })),
        },
      };
    },
  }),
  defineTool({
    name: "get_newsletter",
    title: "Read a newsletter",
    description:
      "Gives the mail as HTML, its revision and how it went. Read it again before every update: the person may have changed words.",
    write: false,
    input: z.object({ id: newsletterId }),
    async run(ctx, input) {
      const found = await getNewsletter(ctx.db, ctx.actor, input.id);
      return {
        text: `"${found.subject}" is ${found.status}. ${linkTo(ctx, found.id)}`,
        data: {
          id: found.id,
          revision: found.revision,
          subject: found.subject,
          previewText: found.previewText,
          tags: found.tags,
          status: found.status,
          ...timesOf(found),
          results: found.results,
          html: withoutMarks(found.html),
        },
      };
    },
  }),
  defineTool({
    name: "create_newsletter",
    title: "Create a newsletter",
    description:
      "Saves a newsletter you designed as a draft. Read get_guide first. It sends nothing: the person reads it, changes words and sends it in the app.",
    write: true,
    input: z.object({
      subject,
      previewText,
      html,
      tags: tags.default([]),
    }),
    async run(ctx, input) {
      const problem = await checkTags(ctx, input.tags);
      if (problem) return { isError: true, text: problem };
      const made = await createNewsletter(ctx.db, ctx.actor, input);
      return {
        text: `Saved as a draft. The person can read, change and send it here: ${linkTo(ctx, made.id)}`,
        data: made,
      };
    },
  }),
  defineTool({
    name: "update_newsletter",
    title: "Change a draft",
    description:
      "Changes a draft. Give only what changes. The html replaces the whole mail, so start from the html of get_newsletter and keep the words the person wrote. An open page in the app shows the change at once.",
    write: true,
    input: z.object({
      id: newsletterId,
      revision: z
        .number()
        .int()
        .describe("The revision from get_newsletter or the last change"),
      subject: subject.optional(),
      previewText: previewText.optional(),
      html: html.optional(),
      tags: tags.optional(),
    }),
    async run(ctx, { id, revision, ...change }) {
      const problem = await checkTags(ctx, change.tags);
      if (problem) return { isError: true, text: problem };
      const changed = await changeDraft(
        ctx.db,
        ctx.actor,
        id,
        revision,
        change,
      );
      return {
        text: `Changed. ${linkTo(ctx, id)}`,
        data: { id, revision: changed.revision },
      };
    },
  }),
];
