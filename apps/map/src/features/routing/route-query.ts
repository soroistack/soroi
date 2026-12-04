import { z } from "zod/v4";

const lngLat = z.tuple([
  z.number().min(-180).max(180),
  z.number().min(-90).max(90),
]);

/** The body of POST /api/route, from the web map, the phone app and MCP. */
export const routeQuerySchema = z.object({
  points: z.array(lngLat).min(2).max(10),
  mode: z.enum(["car", "bike", "foot"]).default("car"),
  heading: z.number().min(0).max(360).optional(),
  alternatives: z.boolean().default(true),
});

export type RouteQueryInput = z.input<typeof routeQuerySchema>;
