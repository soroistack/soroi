import { z } from "zod/v4";
import { findSite } from "~/features/mcp/site-ref";
import {
  createSite,
  listSites,
  updateSite,
} from "~/features/sites/server/service";
import { normalizeDomain, siteInput, snippet } from "~/features/sites/sites";
import { overview, siteStats } from "~/features/stats/server/service";
import { sortRows } from "~/features/stats/stats";
import { env } from "~/platform/env";

// A tool failure the agent should read, such as an unknown app.
export function toolError(message: string) {
  return { toolError: message };
}

interface Tool<S extends z.ZodType> {
  name: string;
  description: string;
  // A write tool changes data. Agents with read access do not see it.
  write: boolean;
  input: S;
  run: (ownerId: string, args: z.infer<S>) => Promise<unknown>;
}

function tool<S extends z.ZodType>(t: Tool<S>) {
  return t;
}

const siteArg = z
  .string()
  .min(1)
  .describe("The app: its id, its domain (shop.ee) or its name");

const installHint =
  "Put the snippet in the <head> of every page of the app, for example in the root layout. Single-page app navigation counts by itself. The script skips localhost unless the tag has data-local.";

async function requireSite(ownerId: string, ref: string) {
  const site = findSite(await listSites(ownerId), ref);
  if (!site)
    throw new Error(`No app matches "${ref}". Call list_apps to see them.`);
  return site;
}

const percent = (change: number | null) =>
  change === null ? "new" : `${Math.round(change * 100)}%`;

export const tools = [
  tool({
    name: "list_apps",
    write: false,
    description:
      "List the apps tracked in Glance with their domain, tag and visitors in the last 7 days.",
    input: z.object({}),
    run: async (ownerId) => {
      const { rows } = await overview(ownerId);
      return sortRows(rows, "visitors").map((r) => ({
        id: r.id,
        name: r.name,
        domain: r.domain,
        tag: r.tag,
        visitors7d: r.current,
        changeVsLastWeek: percent(r.change),
      }));
    },
  }),
  tool({
    name: "link_app",
    write: true,
    description:
      "Link an app to Glance: create it for a domain, or find it if the domain is already linked. Returns the script tag to add to the app's HTML <head>. Use it when the user asks to add analytics or Glance to the app in this repo.",
    input: z.object({
      domain: z
        .string()
        .describe("The app's public domain, like shop.ee or app.example.com"),
      name: z
        .string()
        .optional()
        .describe("A display name. Default: the domain"),
      tag: z
        .string()
        .optional()
        .describe("A group for the overview, like a client or 'Side projects'"),
    }),
    run: async (ownerId, args) => {
      const domain = normalizeDomain(args.domain);
      const existing = findSite(await listSites(ownerId), domain);
      if (existing) {
        return {
          status: "already linked",
          app: existing,
          snippet: snippet(env.BASE_URL, existing.id),
          install: installHint,
        };
      }
      const input = siteInput.safeParse({
        name: args.name ?? domain,
        domain,
        tag: args.tag ?? "",
      });
      if (!input.success) return toolError(z.prettifyError(input.error));
      const res = await createSite(ownerId, input.data);
      if (!res.ok) return toolError(res.message);
      return {
        status: "linked",
        app: res.site,
        snippet: snippet(env.BASE_URL, res.site.id),
        install: installHint,
        dashboard: `${env.BASE_URL}/sites/${res.site.id}`,
      };
    },
  }),
  tool({
    name: "get_snippet",
    write: false,
    description: "Get the script tag of an app that is already linked.",
    input: z.object({ app: siteArg }),
    run: async (ownerId, args) => {
      const site = await requireSite(ownerId, args.app);
      return {
        app: site,
        snippet: snippet(env.BASE_URL, site.id),
        install: installHint,
      };
    },
  }),
  tool({
    name: "update_app",
    write: true,
    description: "Rename an app, change its domain or set its tag.",
    input: z.object({
      app: siteArg,
      name: z.string().optional(),
      domain: z.string().optional(),
      tag: z.string().optional(),
    }),
    run: async (ownerId, args) => {
      const site = await requireSite(ownerId, args.app);
      const input = siteInput.safeParse({
        name: args.name ?? site.name,
        domain: args.domain ?? site.domain,
        tag: args.tag ?? site.tag,
      });
      if (!input.success) return toolError(z.prettifyError(input.error));
      const res = await updateSite(ownerId, site.id, input.data);
      return res.ok ? res.site : toolError(res.message);
    },
  }),
  tool({
    name: "get_overview",
    write: false,
    description:
      "All apps side by side: visitors today, in the last 7 days, the change against the week before, people online now and the daily visitors of the last 14 days (oldest first).",
    input: z.object({}),
    run: async (ownerId) => {
      const { rows, days } = await overview(ownerId);
      return {
        days,
        apps: sortRows(rows, "visitors").map((r) => ({
          name: r.name,
          domain: r.domain,
          tag: r.tag,
          today: r.today,
          visitors7d: r.current,
          visitorsWeekBefore: r.previous,
          change: percent(r.change),
          onlineNow: r.live,
          daily: r.daily,
        })),
      };
    },
  }),
  tool({
    name: "get_app_stats",
    write: false,
    description:
      "One app in detail: visitors and pageviews per day, top pages, sources, countries and devices.",
    input: z.object({
      app: siteArg,
      range: z.enum(["7d", "30d"]).default("7d"),
    }),
    run: async (ownerId, args) => {
      const site = await requireSite(ownerId, args.app);
      const stats = await siteStats(site, args.range);
      return { app: site, ...stats };
    },
  }),
];

// The tools an agent may use with the access the person gave it in Soroi Account.
export function toolsFor(canWrite: boolean) {
  return tools.filter((t) => canWrite || !t.write);
}

export function toolList(canWrite: boolean) {
  return toolsFor(canWrite).map((t) => ({
    name: t.name,
    description: t.description,
    inputSchema: z.toJSONSchema(t.input),
    annotations: { readOnlyHint: !t.write },
  }));
}
