import type { MonitorSummary } from "~/features/monitors/server/service";
import type { DbOrTx } from "~/platform/db";
import { z } from "zod/v4";
import { checkNow } from "~/features/checks/server/runner";
import { formatUptime } from "~/features/history/days";
import {
  createIncident,
  getIncident,
  listIncidents,
  postUpdate,
  savePostmortem,
} from "~/features/incidents/server/service";
import {
  INCIDENT_IMPACTS,
  INCIDENT_STATUSES,
  MAINTENANCE_STATUSES,
  isActive,
} from "~/features/incidents/statuses";
import { DEFAULT_INTERVAL, INTERVALS } from "~/features/monitors/monitor-input";
import {
  createMonitor,
  getMonitor,
  listMonitors,
} from "~/features/monitors/server/service";
import { STATE_LABELS, summaryOf } from "~/features/monitors/states";
import { publicPageUrl } from "~/features/pages/public-url";
import {
  createPage,
  listPages,
  setPageMonitors,
  updatePage,
} from "~/features/pages/server/service";

// The person and agent behind one MCP call, from Account's relay token.
export interface McpActor {
  userId: string;
  workspaceId: string;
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

const monitorUrl = (ctx: ToolContext, id: string) =>
  `${ctx.baseUrl}/monitors/${id}`;
const incidentUrl = (ctx: ToolContext, id: string) =>
  `${ctx.baseUrl}/incidents/${id}`;

const monitorRefs = z
  .array(z.string().min(1))
  .max(100)
  .default([])
  .describe(
    "Affected monitors by name (case ignored) or id. Leave empty when the whole service is affected.",
  );

// Monitors by id or by name. Returns the names it could not find.
async function monitorIdsOf(ctx: ToolContext, refs: string[]) {
  const monitors = await listMonitors(ctx.db, ctx.actor);
  const ids: string[] = [];
  const missing: string[] = [];
  for (const ref of refs) {
    const text = ref.trim().toLowerCase();
    const found =
      monitors.find((item) => item.id === ref.trim()) ??
      monitors.find((item) => item.name.trim().toLowerCase() === text);
    if (found) ids.push(found.id);
    else missing.push(ref);
  }
  return { ids: [...new Set(ids)], missing };
}

function monitorView(ctx: ToolContext, item: MonitorSummary) {
  return {
    id: item.id,
    name: item.name,
    url: item.url,
    state: item.paused ? "paused" : item.state,
    since: item.stateSince.toISOString(),
    uptime30Days: formatUptime(item.uptime),
    averageMsToday: item.averageMs,
    checkEveryMinutes: item.intervalSeconds / 60,
    lastCheckedAt: item.lastCheckedAt?.toISOString() ?? null,
    lastError: item.lastError,
    link: monitorUrl(ctx, item.id),
  };
}

const listMonitorsTool = defineTool({
  name: "list_monitors",
  title: "List monitors",
  description:
    "Lists the workspace's monitors (checked URLs) with their state: operational, degraded, down, maintenance, unknown (no check yet) or paused. Uptime is over the last 30 days.",
  write: false,
  input: z.object({}),
  async run(ctx) {
    const monitors = await listMonitors(ctx.db, ctx.actor);
    return {
      text: `${monitors.length} monitor${monitors.length === 1 ? "" : "s"}.`,
      data: monitors.map((item) => monitorView(ctx, item)),
    };
  },
});

const readStatus = defineTool({
  name: "read_status",
  title: "Read the status",
  description:
    "Without a monitor: the headline for the workspace, each monitor's state, open incidents and scheduled maintenance. With a monitor: its uptime for 1, 7, 30 and 90 days, the response time and its last 12 checks.",
  write: false,
  input: z.object({
    monitor: z
      .string()
      .min(1)
      .optional()
      .describe("A monitor name (case ignored) or id."),
  }),
  async run(ctx, input) {
    if (input.monitor) {
      const { ids, missing } = await monitorIdsOf(ctx, [input.monitor]);
      if (missing.length > 0)
        return fail(`No monitor "${input.monitor}". See list_monitors.`);
      const item = await getMonitor(ctx.db, ctx.actor, ids[0]!);
      return {
        text: `${item.name} is ${item.paused ? "paused" : STATE_LABELS[item.state].toLowerCase()}.`,
        data: {
          ...monitorView(ctx, item),
          uptime: {
            day: formatUptime(item.uptimes.day),
            week: formatUptime(item.uptimes.week),
            month: formatUptime(item.uptimes.month),
            ninetyDays: formatUptime(item.uptimes.quarter),
          },
          recentChecks: item.recent.map((check) => ({
            at: check.checkedAt.toISOString(),
            result: check.result,
            statusCode: check.statusCode,
            ms: check.responseMs,
            error: check.error,
          })),
        },
      };
    }
    const now = new Date();
    const [monitors, incidents] = await Promise.all([
      listMonitors(ctx.db, ctx.actor, now),
      listIncidents(ctx.db, ctx.actor, { limit: 50 }, now),
    ]);
    const summary = summaryOf(
      monitors.filter((item) => !item.paused).map((item) => item.state),
    );
    return {
      text:
        monitors.length === 0
          ? "No monitors yet. Add one with create_monitor."
          : `${summary.text}.`,
      data: {
        monitors: monitors.map((item) => ({
          name: item.name,
          state: item.paused ? "paused" : item.state,
          since: item.stateSince.toISOString(),
          lastError: item.lastError,
        })),
        openIncidents: incidents
          .filter((item) => item.kind === "incident" && isActive(item, now))
          .map((item) => ({
            id: item.id,
            title: item.title,
            status: item.status,
            impact: item.impact,
            link: incidentUrl(ctx, item.id),
          })),
        maintenance: incidents
          .filter(
            (item) =>
              item.kind === "maintenance" && item.status !== "completed",
          )
          .map((item) => ({
            id: item.id,
            title: item.title,
            status: item.status,
            startsAt: item.startsAt.toISOString(),
            endsAt: item.endsAt?.toISOString() ?? null,
          })),
      },
    };
  },
});

const createMonitorTool = defineTool({
  name: "create_monitor",
  title: "Add a monitor",
  description: `Adds a URL to check. The first check runs at once. Down means two failed checks in a row; an answer slower than slow_ms makes it degraded. Intervals in seconds: ${INTERVALS.join(", ")}.`,
  write: true,
  input: z.object({
    name: z.string().min(1).max(80),
    url: z.string().min(1).describe("A full https:// or http:// address."),
    interval_seconds: z.number().int().default(DEFAULT_INTERVAL),
    expected_status: z
      .number()
      .int()
      .nullable()
      .default(null)
      .describe("The HTTP status the check expects. Null: any 2xx."),
    keyword: z
      .string()
      .nullable()
      .default(null)
      .describe("Text the page must contain. Null: no text check."),
    slow_ms: z.number().int().default(2000),
  }),
  async run(ctx, input) {
    const row = await createMonitor(ctx.db, ctx.actor, {
      name: input.name,
      url: input.url,
      intervalSeconds: input.interval_seconds,
      expectedStatus: input.expected_status,
      keyword: input.keyword,
      slowMs: input.slow_ms,
    });
    const after = await checkNow(ctx.db, row);
    return {
      text: `Added ${row.name}. First check: ${after?.lastError ?? "OK"}.`,
      data: { id: row.id, link: monitorUrl(ctx, row.id) },
    };
  },
});

const listIncidentsTool = defineTool({
  name: "list_incidents",
  title: "List incidents",
  description:
    "Lists incidents and scheduled maintenance, newest first, with their status and affected monitors.",
  write: false,
  input: z.object({
    monitor: z
      .string()
      .min(1)
      .optional()
      .describe("Only incidents of this monitor (name or id)."),
  }),
  async run(ctx, input) {
    let monitorId: string | undefined;
    if (input.monitor) {
      const { ids, missing } = await monitorIdsOf(ctx, [input.monitor]);
      if (missing.length > 0)
        return fail(`No monitor "${input.monitor}". See list_monitors.`);
      monitorId = ids[0];
    }
    const items = await listIncidents(ctx.db, ctx.actor, {
      monitorId,
      limit: 50,
    });
    return {
      text: `${items.length} incident${items.length === 1 ? "" : "s"} and maintenance windows.`,
      data: items.map((item) => ({
        id: item.id,
        kind: item.kind,
        title: item.title,
        impact: item.impact,
        status: item.status,
        startsAt: item.startsAt.toISOString(),
        endsAt: item.endsAt?.toISOString() ?? null,
        resolvedAt: item.resolvedAt?.toISOString() ?? null,
        hasPostmortem: item.hasPostmortem,
        monitors: item.monitors.map((monitor) => monitor.name),
        link: incidentUrl(ctx, item.id),
      })),
    };
  },
});

const getIncidentTool = defineTool({
  name: "get_incident",
  title: "Read an incident",
  description:
    "Returns one incident with every update (newest first), the affected monitors and the postmortem in Markdown. Read it before you write a postmortem.",
  write: false,
  input: z.object({ incident: z.uuid().describe("The incident id.") }),
  async run(ctx, input) {
    const item = await getIncident(ctx.db, ctx.actor, input.incident);
    return {
      text: `${item.title} (${item.status}).`,
      data: {
        ...item,
        startsAt: item.startsAt.toISOString(),
        endsAt: item.endsAt?.toISOString() ?? null,
        resolvedAt: item.resolvedAt?.toISOString() ?? null,
        updatedAt: item.updatedAt.toISOString(),
        postmortemAt: item.postmortemAt?.toISOString() ?? null,
        monitors: item.monitors.map((monitor) => monitor.name),
        updates: item.updates.map((update) => ({
          ...update,
          createdAt: update.createdAt.toISOString(),
        })),
        link: incidentUrl(ctx, item.id),
      },
    };
  },
});

const createIncidentTool = defineTool({
  name: "create_incident",
  title: "Open an incident",
  description:
    "Opens an incident with its first update. It shows at once on the public status pages that list an affected monitor (or on all pages when no monitor is given). Write the message for the public: short, plain and calm.",
  write: true,
  input: z.object({
    title: z.string().min(1).max(160),
    impact: z
      .enum(INCIDENT_IMPACTS)
      .describe("degraded: slow or partly broken. down: not working."),
    status: z.enum(INCIDENT_STATUSES).default("investigating"),
    message: z.string().min(1).max(5000),
    monitors: monitorRefs,
  }),
  async run(ctx, input) {
    const { ids, missing } = await monitorIdsOf(ctx, input.monitors);
    if (missing.length > 0)
      return fail(
        `No monitor ${missing.map((ref) => `"${ref}"`).join(", ")}. See list_monitors.`,
      );
    const row = await createIncident(ctx.db, ctx.actor, {
      kind: "incident",
      title: input.title,
      impact: input.impact,
      status: input.status,
      body: input.message,
      monitorIds: ids,
    });
    return {
      text: `Opened "${row.title}".`,
      data: { id: row.id, link: incidentUrl(ctx, row.id) },
    };
  },
});

const postIncidentUpdate = defineTool({
  name: "post_incident_update",
  title: "Post an incident update",
  description: `Adds an update to an incident or a maintenance window and sets its status. Incidents: ${INCIDENT_STATUSES.join(", ")}. Maintenance: ${MAINTENANCE_STATUSES.join(", ")}. "resolved" and "completed" close it. The text shows on the public status page.`,
  write: true,
  input: z.object({
    incident: z.uuid().describe("The incident id."),
    status: z.enum([...INCIDENT_STATUSES, ...MAINTENANCE_STATUSES]),
    message: z.string().min(1).max(5000),
  }),
  async run(ctx, input) {
    const row = await postUpdate(ctx.db, ctx.actor, input.incident, {
      status: input.status,
      body: input.message,
    });
    return {
      text: `Posted. "${row.title}" is now ${row.status}.`,
      data: { link: incidentUrl(ctx, row.id) },
    };
  },
});

const scheduleMaintenance = defineTool({
  name: "schedule_maintenance",
  title: "Schedule maintenance",
  description:
    "Plans a maintenance window. During the window the affected monitors show maintenance, and their checks do not count as downtime. Times are ISO 8601 with a zone, like 2026-12-10T02:00:00+02:00.",
  write: true,
  input: z.object({
    title: z.string().min(1).max(160),
    message: z.string().min(1).max(5000),
    starts_at: z.iso.datetime({ offset: true }),
    ends_at: z.iso.datetime({ offset: true }),
    monitors: monitorRefs,
  }),
  async run(ctx, input) {
    const { ids, missing } = await monitorIdsOf(ctx, input.monitors);
    if (missing.length > 0)
      return fail(
        `No monitor ${missing.map((ref) => `"${ref}"`).join(", ")}. See list_monitors.`,
      );
    const row = await createIncident(ctx.db, ctx.actor, {
      kind: "maintenance",
      title: input.title,
      body: input.message,
      startsAt: new Date(input.starts_at),
      endsAt: new Date(input.ends_at),
      monitorIds: ids,
    });
    return {
      text: `Scheduled "${row.title}".`,
      data: { id: row.id, link: incidentUrl(ctx, row.id) },
    };
  },
});

const writePostmortem = defineTool({
  name: "write_postmortem",
  title: "Write a postmortem",
  description:
    "Saves the incident's postmortem in Markdown. It replaces the old one and shows on the public incident page. Use headings for: what happened, impact, cause, fix, follow-ups. Base it on get_incident and what the user tells you. Empty text removes it.",
  write: true,
  input: z.object({
    incident: z.uuid().describe("The incident id."),
    markdown: z.string().max(50_000),
  }),
  async run(ctx, input) {
    const row = await savePostmortem(
      ctx.db,
      ctx.actor,
      input.incident,
      input.markdown,
    );
    return {
      text: row.postmortem
        ? `Saved the postmortem of "${row.title}".`
        : `Removed the postmortem of "${row.title}".`,
      data: { link: incidentUrl(ctx, row.id) },
    };
  },
});

const saveStatusPage = defineTool({
  name: "save_status_page",
  title: "Create or update a status page",
  description:
    "Creates a public status page at status.<domain>/<slug>, or updates the page with this slug in this workspace. The monitors list replaces the page's monitors, in this order. A label is the public name; monitor URLs never show.",
  write: true,
  input: z.object({
    slug: z
      .string()
      .min(1)
      .describe("Lower case letters, digits and dashes, e.g. acme."),
    title: z.string().min(1).max(80),
    published: z
      .boolean()
      .default(true)
      .describe("False keeps it a draft that only members see."),
    monitors: z
      .array(
        z.object({
          monitor: z.string().min(1).describe("Monitor name or id."),
          label: z.string().max(80).nullable().default(null),
        }),
      )
      .max(100),
  }),
  async run(ctx, input) {
    const known = await listMonitors(ctx.db, ctx.actor);
    const items: { monitorId: string; label: string | null }[] = [];
    const missing: string[] = [];
    for (const entry of input.monitors) {
      const text = entry.monitor.trim().toLowerCase();
      const found =
        known.find((item) => item.id === entry.monitor.trim()) ??
        known.find((item) => item.name.trim().toLowerCase() === text);
      if (!found) missing.push(entry.monitor);
      else if (!items.some((item) => item.monitorId === found.id))
        items.push({ monitorId: found.id, label: entry.label });
    }
    if (missing.length > 0) {
      return fail(`No monitor named ${missing.join(", ")}.`);
    }
    const values = {
      title: input.title,
      slug: input.slug,
      published: input.published,
    };
    const existing = (await listPages(ctx.db, ctx.actor)).find(
      (item) => item.slug === input.slug.trim().toLowerCase(),
    );
    const row = existing
      ? await updatePage(ctx.db, ctx.actor, existing.id, values)
      : await createPage(ctx.db, ctx.actor, values);
    await setPageMonitors(ctx.db, ctx.actor, row.id, items);
    const link = publicPageUrl(row.slug);
    return {
      text: `${existing ? "Updated" : "Created"} "${row.title}" with ${items.length} monitors. ${row.published ? "Published" : "Draft"}: ${link}`,
      data: { id: row.id, link, published: row.published },
    };
  },
});

export const tools: McpTool[] = [
  listMonitorsTool,
  readStatus,
  listIncidentsTool,
  getIncidentTool,
  createMonitorTool,
  createIncidentTool,
  postIncidentUpdate,
  scheduleMaintenance,
  writePostmortem,
  saveStatusPage,
];
