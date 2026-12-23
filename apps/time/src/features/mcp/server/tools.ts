import type { EntryRow } from "~/features/entries/server/service";
import type { Actor } from "~/platform/actor";
import type { DbOrTx } from "~/platform/db";
import { z } from "zod/v4";
import { problemLabels } from "~/features/cleanup/problems";
import { cleanupList } from "~/features/cleanup/server/service";
import { decimalHours, entryLength } from "~/features/clock/duration";
import {
  addDays,
  isDate,
  localDate,
  localTime,
  mondayOf,
  startOfDay,
} from "~/features/clock/zone";
import { entryTimes } from "~/features/entries/server/local-times";
import {
  createEntry,
  deleteEntry,
  getEntry,
  listEntries,
  runningEntry,
  startTimer,
  stopTimer,
  updateEntry,
} from "~/features/entries/server/service";
import { createLock } from "~/features/locks/server/service";
import {
  displayName,
  workspaceMembers,
} from "~/features/members/server/members";
import {
  CURRENCIES,
  MAX_HOURLY_RATE,
  plainAmount,
} from "~/features/projects/money";
import { PROJECT_COLOR_IDS } from "~/features/projects/project-colors";
import {
  createClient,
  createProject,
  findClient,
  findProject,
  listCatalog,
  updateClient,
} from "~/features/projects/server/service";
import {
  askQuestion,
  getQuestion,
  listQuestions,
  replyToQuestion,
} from "~/features/questions/server/service";
import { hoursReport } from "~/features/report/server/service";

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

const dateSchema = z
  .string()
  .refine(isDate, "Use a date like 2026-12-04.")
  .describe("A day as YYYY-MM-DD, in the person's time zone.");
const timeSchema = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Use a time like 09:30.")
  .describe("A wall-clock time as HH:MM, 24 hours.");
const projectRef = z
  .string()
  .min(1)
  .describe("The project name (case ignored) or id. Leave out for no project.");
const personRef = z
  .string()
  .min(1)
  .describe("A member's e-mail, name or id. Admins only.");

async function projectIdOf(ctx: ToolContext, ref: string | undefined) {
  if (ref === undefined) return { ok: true as const, id: undefined };
  if (ref.trim() === "" || ref.toLowerCase() === "none") {
    return { ok: true as const, id: null };
  }
  const found = await findProject(ctx.db, ctx.actor, ref);
  return found
    ? { ok: true as const, id: found.id }
    : {
        ok: false as const,
        error: `No active project "${ref}". See list_projects.`,
      };
}

async function personOf(ctx: ToolContext, ref: string) {
  const members = await workspaceMembers(ctx.db, ctx.actor.workspaceId);
  const text = ref.trim().toLowerCase();
  if (text === "me") return members.find((m) => m.userId === ctx.actor.userId);
  return members.find(
    (member) =>
      member.userId === ref.trim() ||
      member.email.toLowerCase() === text ||
      member.name.trim().toLowerCase() === text,
  );
}

async function entryView(ctx: ToolContext, entries: EntryRow[]) {
  const [{ projects }, members] = await Promise.all([
    listCatalog(ctx.db, ctx.actor),
    workspaceMembers(ctx.db, ctx.actor.workspaceId),
  ]);
  const projectName = new Map(projects.map((p) => [p.id, p.name]));
  const names = new Map(members.map((m) => [m.userId, displayName(m)]));
  const zone = ctx.actor.timeZone;
  const now = Date.now();
  return entries.map((entry) => ({
    id: entry.id,
    person: names.get(entry.userId) ?? "Former member",
    date: localDate(entry.startedAt, zone),
    start: localTime(entry.startedAt, zone),
    end: entry.endedAt ? localTime(entry.endedAt, zone) : null,
    hours: decimalHours(entryLength(entry, now)),
    project: entry.projectId
      ? (projectName.get(entry.projectId) ?? null)
      : null,
    description: entry.description,
    running: entry.endedAt === null,
    locked: entry.locked,
  }));
}

const listProjects = defineTool({
  name: "list_projects",
  title: "List clients and projects",
  description:
    "Lists the workspace's clients and their projects. Archived ones are marked.",
  write: false,
  input: z.object({}),
  async run(ctx) {
    const { clients, projects } = await listCatalog(ctx.db, ctx.actor);
    return {
      text: `${projects.length} projects, ${clients.length} clients.`,
      data: {
        clients: clients.map((c) => ({
          id: c.id,
          name: c.name,
          hourlyRate: c.hourlyRate === null ? null : plainAmount(c.hourlyRate),
          currency: c.currency,
          archived: c.archived,
        })),
        projects: projects.map((p) => ({
          id: p.id,
          name: p.name,
          client: p.clientName,
          // Billed hours per worked hour. Only owners and admins see it.
          multiplier: p.billPercent === null ? null : p.billPercent / 100,
          archived: p.archived,
        })),
      },
    };
  },
});

const getTimer = defineTool({
  name: "get_timer",
  title: "Get the running timer",
  description: "Returns the person's running timer, or says that none runs.",
  write: false,
  input: z.object({}),
  async run(ctx) {
    const running = await runningEntry(ctx.db, ctx.actor);
    if (!running) return { text: "No timer runs." };
    const [view] = await entryView(ctx, [running]);
    return {
      text: `A timer runs since ${view!.start} (${view!.hours} h).`,
      data: view,
    };
  },
});

const startTimerTool = defineTool({
  name: "start_timer",
  title: "Start a timer",
  description:
    "Starts the person's timer now. A timer that already runs stops first.",
  write: true,
  input: z.object({
    description: z.string().max(500).optional(),
    project: projectRef.optional(),
  }),
  async run(ctx, input) {
    const project = await projectIdOf(ctx, input.project);
    if (!project.ok) return fail(project.error);
    const entry = await startTimer(ctx.db, ctx.actor, {
      description: input.description,
      projectId: project.id ?? null,
    });
    const [view] = await entryView(ctx, [entry]);
    return {
      text: `Timer started at ${view!.start}. ${ctx.baseUrl}/`,
      data: view,
    };
  },
});

const stopTimerTool = defineTool({
  name: "stop_timer",
  title: "Stop the timer",
  description: "Stops the person's running timer.",
  write: true,
  input: z.object({}),
  async run(ctx) {
    const entry = await stopTimer(ctx.db, ctx.actor);
    if (!entry) return { text: "No timer was running." };
    const [view] = await entryView(ctx, [entry]);
    return { text: `Timer stopped: ${view!.hours} h.`, data: view };
  },
});

const listEntriesTool = defineTool({
  name: "list_entries",
  title: "List time entries",
  description:
    "Lists entries that start between two days, both included. Default: the current week. Admins can give a person.",
  write: false,
  input: z.object({
    from: dateSchema.optional(),
    to: dateSchema.optional(),
    person: personRef.optional(),
  }),
  async run(ctx, input) {
    const zone = ctx.actor.timeZone;
    const monday = mondayOf(localDate(new Date(), zone));
    const from = input.from ?? monday;
    const to = input.to ?? addDays(from, 6);
    if (to < from) return fail("The end day is before the start day.");
    let userId = ctx.actor.userId;
    if (input.person) {
      const person = await personOf(ctx, input.person);
      if (!person) return fail(`No member "${input.person}".`);
      userId = person.userId;
    }
    const entries = await listEntries(ctx.db, ctx.actor, {
      userId,
      from: startOfDay(from, zone),
      to: startOfDay(addDays(to, 1), zone),
    });
    const view = await entryView(ctx, entries.reverse());
    const total = view.reduce((sum, e) => sum + Number(e.hours), 0);
    return {
      text: `${view.length} entries from ${from} to ${to}, ${total.toFixed(2)} h. Times are in ${zone}.`,
      data: view,
    };
  },
});

const addEntry = defineTool({
  name: "add_entry",
  title: "Add a time entry",
  description:
    "Adds a finished entry. An end before the start means the next day. Admins can add for another person.",
  write: true,
  input: z.object({
    date: dateSchema,
    start: timeSchema,
    end: timeSchema,
    description: z.string().max(500).optional(),
    project: projectRef.optional(),
    person: personRef.optional(),
  }),
  async run(ctx, input) {
    const project = await projectIdOf(ctx, input.project);
    if (!project.ok) return fail(project.error);
    let userId: string | undefined;
    if (input.person) {
      const person = await personOf(ctx, input.person);
      if (!person) return fail(`No member "${input.person}".`);
      userId = person.userId;
    }
    const times = entryTimes(input, ctx.actor.timeZone);
    const entry = await createEntry(ctx.db, ctx.actor, {
      userId,
      description: input.description,
      projectId: project.id ?? null,
      startedAt: times.startedAt,
      endedAt: times.endedAt!,
    });
    const [view] = await entryView(ctx, [entry]);
    return { text: `Added ${view!.hours} h on ${view!.date}.`, data: view };
  },
});

const updateEntryTool = defineTool({
  name: "update_entry",
  title: "Change a time entry",
  description:
    "Changes an entry's description, project or times. Give date, start and end together to move it. Entries in a locked period cannot change.",
  write: true,
  input: z.object({
    entry: z.uuid().describe("The entry id from list_entries."),
    description: z.string().max(500).optional(),
    project: projectRef.optional(),
    date: dateSchema.optional(),
    start: timeSchema.optional(),
    end: timeSchema.optional(),
  }),
  async run(ctx, input) {
    const project = await projectIdOf(ctx, input.project);
    if (!project.ok) return fail(project.error);
    const current = await getEntry(ctx.db, ctx.actor, input.entry);
    const zone = ctx.actor.timeZone;
    const wantsTimes = input.date || input.start || input.end;
    const times = wantsTimes
      ? entryTimes(
          {
            date: input.date ?? localDate(current.startedAt, zone),
            start: input.start ?? localTime(current.startedAt, zone),
            end:
              input.end ??
              (current.endedAt ? localTime(current.endedAt, zone) : null),
          },
          zone,
        )
      : {};
    const entry = await updateEntry(ctx.db, ctx.actor, input.entry, {
      description: input.description,
      projectId: project.id,
      ...times,
    });
    const [view] = await entryView(ctx, [entry]);
    return { text: "Entry changed.", data: view };
  },
});

const deleteEntryTool = defineTool({
  name: "delete_entry",
  title: "Delete a time entry",
  description: "Deletes an entry. The change log keeps who deleted it.",
  write: true,
  input: z.object({ entry: z.uuid() }),
  async run(ctx, input) {
    await deleteEntry(ctx.db, ctx.actor, input.entry);
    return { text: "Entry deleted." };
  },
});

const createProjectTool = defineTool({
  name: "create_project",
  title: "Create a project",
  description:
    "Creates a project. With a client name, the client is made too when it does not exist. multiplier bills each worked hour as that many hours (default 1). Owners and admins only.",
  write: true,
  input: z.object({
    name: z.string().trim().min(1).max(120),
    client: z.string().trim().min(1).max(120).optional(),
    color: z.enum(PROJECT_COLOR_IDS as [string, ...string[]]).optional(),
    multiplier: z.number().min(0.1).max(10).optional(),
  }),
  async run(ctx, input) {
    let clientId: string | null = null;
    if (input.client) {
      const found = await findClient(ctx.db, ctx.actor, input.client);
      clientId =
        found?.id ??
        (await createClient(ctx.db, ctx.actor, { name: input.client })).id;
    }
    const { id } = await createProject(ctx.db, ctx.actor, {
      name: input.name,
      clientId,
      color: input.color,
      billPercent:
        input.multiplier === undefined
          ? undefined
          : Math.round(input.multiplier * 100),
    });
    return {
      text: `Project "${input.name}" created. ${ctx.baseUrl}/projects`,
      data: { id },
    };
  },
});

const setClientRate = defineTool({
  name: "set_client_rate",
  title: "Set a client's hourly rate",
  description:
    "Sets the price of one hour for a client and its currency (default: the client's current one, EUR for new clients). Exports then show amounts. Leave out hourlyRate to remove the price. Owners and admins only.",
  write: true,
  input: z.object({
    client: z.string().trim().min(1).max(120),
    hourlyRate: z
      .number()
      .min(0)
      .max(MAX_HOURLY_RATE / 100)
      .optional(),
    currency: z.enum(CURRENCIES).optional(),
  }),
  async run(ctx, input) {
    const found = await findClient(ctx.db, ctx.actor, input.client);
    if (!found) return fail(`No client "${input.client}".`);
    const hourlyRate =
      input.hourlyRate === undefined
        ? null
        : Math.round(input.hourlyRate * 100);
    await updateClient(ctx.db, ctx.actor, found.id, {
      hourlyRate,
      currency: input.currency,
    });
    const { clients } = await listCatalog(ctx.db, ctx.actor);
    const currency = clients.find((c) => c.id === found.id)?.currency ?? "EUR";
    return {
      text:
        hourlyRate === null
          ? `${found.name} has no hourly rate now.`
          : `${found.name}: ${plainAmount(hourlyRate)} ${currency} per hour.`,
    };
  },
});

const reportTool = defineTool({
  name: "hours_report",
  title: "Hours for an invoice",
  description:
    'Totals the hours of a client in a period, per project and per person, with amounts in euros for clients that have an hourly rate. hours are worked hours; billedHours add the workspace billing rule (minimum and rounding per entry) and the project multiplier. Exports and amounts use billedHours. client: a name or id, "all" or "none" (projects without a client). Owners and admins only.',
  write: false,
  input: z.object({
    client: z.string().min(1),
    from: dateSchema,
    to: dateSchema,
  }),
  async run(ctx, input) {
    let client = input.client;
    if (client !== "all" && client !== "none") {
      const found = await findClient(ctx.db, ctx.actor, client);
      if (!found) return fail(`No client "${input.client}".`);
      client = found.id;
    }
    const report = await hoursReport(ctx.db, ctx.actor, {
      client,
      from: input.from,
      to: input.to,
    });
    const query = new URLSearchParams({
      client,
      from: input.from,
      to: input.to,
    });
    return {
      text: `${report.client.name}: ${decimalHours(report.totalMs)} h worked, ${decimalHours(report.totalBilledMs)} h billed${report.totals.map((t) => `, ${plainAmount(t.amount)} ${t.currency}`).join("")} from ${input.from} to ${input.to}. PDF: ${ctx.baseUrl}/api/export?${query}&format=pdf (needs a signed-in browser). Page: ${ctx.baseUrl}/export?${query}`,
      data: {
        projects: report.projects.map((p) => ({
          name: p.name,
          hours: decimalHours(p.ms),
          billedHours: decimalHours(p.billedMs),
          multiplier: p.billPercent / 100,
          hourlyRate: p.hourlyRate === null ? null : plainAmount(p.hourlyRate),
          amount: p.amount === null ? null : plainAmount(p.amount),
          currency: p.currency,
        })),
        people: report.people.map((p) => ({
          name: p.name,
          hours: decimalHours(p.ms),
          billedHours: decimalHours(p.billedMs),
        })),
        total: decimalHours(report.totalMs),
        billedTotal: decimalHours(report.totalBilledMs),
        rule: report.rule,
        totalAmounts: report.totals.map((t) => ({
          amount: plainAmount(t.amount),
          currency: t.currency,
        })),
        runningTimers: report.running,
        locked: report.locked,
      },
    };
  },
});

const findProblemsTool = defineTool({
  name: "find_problems",
  title: "Find entries that look wrong",
  description:
    "Lists overlapping entries, entries over 10 hours, entries without a project and entries under a minute. Default: the last 30 days. Owners and admins only.",
  write: false,
  input: z.object({ from: dateSchema.optional(), to: dateSchema.optional() }),
  async run(ctx, input) {
    const today = localDate(new Date(), ctx.actor.timeZone);
    const items = await cleanupList(ctx.db, ctx.actor, {
      from: input.from ?? addDays(today, -30),
      to: input.to ?? today,
    });
    const view = await entryView(ctx, items);
    return {
      text: `${items.length} entries look wrong. ${ctx.baseUrl}/cleanup`,
      data: view.map((entry, index) => ({
        ...entry,
        problems: items[index]!.kinds.map((kind) => problemLabels[kind]),
      })),
    };
  },
});

const listQuestionsTool = defineTool({
  name: "list_questions",
  title: "List questions about hours",
  description:
    "Lists questions admins asked about hours. A member sees the questions about their own hours.",
  write: false,
  input: z.object({ status: z.enum(["open", "resolved", "all"]).optional() }),
  async run(ctx, input) {
    const rows = await listQuestions(ctx.db, ctx.actor, input);
    return {
      text: `${rows.length} questions.`,
      data: rows.map((row) => ({
        id: row.id,
        status: row.status,
        unread: row.unread,
        about: row.entryId
          ? { entry: row.entryId }
          : { from: row.startDate, to: row.endDate },
        question: row.firstMessage,
        url: `${ctx.baseUrl}/questions/${row.id}`,
      })),
    };
  },
});

const getQuestionTool = defineTool({
  name: "get_question",
  title: "Read a question",
  description:
    "Returns a question with its messages, the entries it is about, and their changes since it was asked.",
  write: false,
  input: z.object({ question: z.uuid() }),
  async run(ctx, input) {
    const thread = await getQuestion(ctx.db, ctx.actor, input.question);
    const members = await workspaceMembers(ctx.db, ctx.actor.workspaceId);
    const names = new Map(members.map((m) => [m.userId, displayName(m)]));
    return {
      text: `${ctx.baseUrl}/questions/${input.question}`,
      data: {
        status: thread.question.status,
        messages: thread.messages.map((m) => ({
          from: names.get(m.authorId) ?? "Former member",
          at: m.createdAt.toISOString(),
          text: m.body,
        })),
        entries: await entryView(ctx, thread.entries),
        changes: thread.changes.map((c) => ({
          by: names.get(c.actorId) ?? "Former member",
          kind: c.kind,
          before: c.before,
          after: c.after,
          at: c.at.toISOString(),
        })),
      },
    };
  },
});

const askQuestionTool = defineTool({
  name: "ask_question",
  title: "Ask about hours",
  description:
    "Asks a person about one entry, or about their hours in a period (person, from, to). They get a notice in Soroi Time. Owners and admins only.",
  write: true,
  input: z.object({
    text: z.string().trim().min(1).max(4000),
    entry: z.uuid().optional(),
    person: personRef.optional(),
    from: dateSchema.optional(),
    to: dateSchema.optional(),
  }),
  async run(ctx, input) {
    let personId: string | undefined;
    if (!input.entry) {
      if (!input.person || !input.from || !input.to) {
        return fail("Give an entry, or a person with from and to.");
      }
      const person = await personOf(ctx, input.person);
      if (!person) return fail(`No member "${input.person}".`);
      personId = person.userId;
    }
    const { id } = await askQuestion(ctx.db, ctx.actor, {
      body: input.text,
      entryId: input.entry,
      personId,
      from: input.from,
      to: input.to,
    });
    return { text: `Asked. ${ctx.baseUrl}/questions/${id}`, data: { id } };
  },
});

const answerQuestion = defineTool({
  name: "answer_question",
  title: "Answer a question",
  description: "Writes a message in a question's thread.",
  write: true,
  input: z.object({
    question: z.uuid(),
    text: z.string().trim().min(1).max(4000),
  }),
  async run(ctx, input) {
    await replyToQuestion(ctx.db, ctx.actor, input.question, input.text);
    return { text: `Sent. ${ctx.baseUrl}/questions/${input.question}` };
  },
});

const lockPeriod = defineTool({
  name: "lock_period",
  title: "Lock an invoiced period",
  description:
    "Locks a client's entries in a period, so they cannot change. Without a client it locks every entry. Owners and admins only.",
  write: true,
  input: z.object({
    from: dateSchema,
    to: dateSchema,
    client: z.string().min(1).optional(),
    note: z.string().max(200).optional(),
  }),
  async run(ctx, input) {
    let clientId: string | null = null;
    if (input.client) {
      const found = await findClient(ctx.db, ctx.actor, input.client);
      if (!found) return fail(`No client "${input.client}".`);
      clientId = found.id;
    }
    await createLock(ctx.db, ctx.actor, {
      clientId,
      from: input.from,
      to: input.to,
      note: input.note,
    });
    return {
      text: `Locked ${input.from} to ${input.to}. ${ctx.baseUrl}/export`,
    };
  },
});

export const tools: McpTool[] = [
  getTimer,
  startTimerTool,
  stopTimerTool,
  listEntriesTool,
  addEntry,
  updateEntryTool,
  deleteEntryTool,
  listProjects,
  createProjectTool,
  setClientRate,
  reportTool,
  findProblemsTool,
  lockPeriod,
  listQuestionsTool,
  getQuestionTool,
  askQuestionTool,
  answerQuestion,
];
