import type { DbOrTx } from "~/platform/db";
import { formatDistance, formatDuration, maneuverText } from "@soroi/map-nav";
import { z } from "zod/v4";
import { directionsUrl } from "~/features/map/map-url";
import { searchPlaces } from "~/features/places/server/search";
import { planRoutes } from "~/features/routing/server/plan";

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

const lngLat = z
  .tuple([z.number(), z.number()])
  .describe("[longitude, latitude]");

// A stop is a place name or address to search, or coordinates.
const stop = z.union([z.string().min(2), lngLat]);

async function resolveStop(
  value: string | [number, number],
  near?: [number, number],
) {
  if (typeof value !== "string")
    return { name: value.join(", "), position: value };
  const [best] = await searchPlaces(value, { near, limit: 1 });
  return best
    ? {
        name: [best.name, best.area].filter(Boolean).join(", "),
        position: best.position,
      }
    : null;
}

export const tools: McpTool[] = [
  defineTool({
    name: "search_places",
    title: "Search places",
    description:
      "Finds places, streets and addresses worldwide (OpenStreetMap). Give `near` to rank places close to a point first.",
    write: false,
    input: z.object({ query: z.string().min(2), near: lngLat.optional() }),
    run: async (_ctx, input) => {
      const places = await searchPlaces(input.query, {
        near: input.near,
        limit: 8,
      });
      if (!places.length)
        return { text: `Nothing found for "${input.query}".` };
      return { text: `${places.length} places.`, data: places };
    },
  }),
  defineTool({
    name: "plan_route",
    title: "Plan a route",
    description:
      "Plans routes between two or more stops by car, bike or on foot. Anywhere in the world; car routes in Estonia include live traffic and road closures. Stops are place names, addresses or [lng, lat]. Give departAt or arriveBy (ISO time with offset) to plan a later trip. Returns the time, the delay from traffic, when to leave and arrive, the steps and a link that opens the route in Soroi Map.",
    write: false,
    input: z.object({
      stops: z.array(stop).min(2).max(10),
      mode: z.enum(["car", "bike", "foot"]).default("car"),
      language: z.enum(["et", "en"]).default("en"),
      departAt: z.iso.datetime({ offset: true }).optional(),
      arriveBy: z.iso.datetime({ offset: true }).optional(),
    }),
    run: async (ctx, input) => {
      const resolved = [];
      for (const value of input.stops) {
        const place = await resolveStop(value, resolved.at(-1)?.position);
        if (!place)
          return fail(
            `No place found for "${String(value)}". Try search_places.`,
          );
        resolved.push(place);
      }
      const points = resolved.map((p) => p.position);
      const [best, ...others] = await planRoutes({
        points,
        mode: input.mode,
        alternatives: true,
        departAt: input.departAt,
        arriveBy: input.arriveBy,
      });
      if (!best) return fail("No route between these stops.");
      const lang = input.language;
      const delay = Math.max(0, best.duration - best.durationFreeFlow);
      const summary = [
        `${resolved.map((p) => p.name).join(" → ")}`,
        `${formatDuration(best.duration, lang)}, ${formatDistance(best.distance, lang)}${delay >= 60 ? `, ${formatDuration(delay, lang)} of it from traffic` : ""}.`,
        `Open: ${directionsUrl(ctx.baseUrl, points, input.mode)}`,
      ].join("\n");
      return {
        text: summary,
        data: {
          stops: resolved,
          duration: Math.round(best.duration),
          trafficDelay: Math.round(delay),
          distance: Math.round(best.distance),
          departure: best.departure
            ? new Date(best.departure).toISOString()
            : null,
          arrival: best.arrival ? new Date(best.arrival).toISOString() : null,
          steps: best.maneuvers.map(
            (m) =>
              `${maneuverText(m, lang)} (${formatDistance(m.distance, lang)})`,
          ),
          alternatives: others.map((r) => ({
            duration: Math.round(r.duration),
            distance: Math.round(r.distance),
          })),
        },
      };
    },
  }),
];
