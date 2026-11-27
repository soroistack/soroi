import type { Route } from "~/features/apps/host-protocol";
import { z } from "zod/v4";
import { HOST_STATE_PATH } from "~/features/apps/engine/host-runtime";
import { routeSchema } from "~/features/apps/host-protocol";

import type { HostContext } from "./host-context";

// What the agent remembers between commands: the routes Dokkr sent last, and the live container of
// each app. Caddy sends traffic to the live container's address on the "dokkr" network.
const liveAppSchema = z.object({
  container: z.string(),
  image: z.string(),
  // Null while the app is stopped. Caddy then answers 503.
  address: z.string().nullable(),
});

const hostStateSchema = z.object({
  routes: z.array(routeSchema),
  apps: z.record(z.string(), liveAppSchema),
  // Start command overrides by image tag, so a rollback starts the image the same way.
  startCommands: z.record(z.string(), z.string()).default({}),
  // One-time host migrations that finished, e.g. "rename-to-dokkr".
  migrations: z.array(z.string()).optional(),
});

export type HostState = z.infer<typeof hostStateSchema>;
export type LiveApp = z.infer<typeof liveAppSchema>;

export async function readHostState(
  ctx: Pick<HostContext, "files">,
): Promise<HostState> {
  const text = await ctx.files.read(HOST_STATE_PATH);
  if (!text) return { routes: [], apps: {}, startCommands: {} };
  return hostStateSchema.parse(JSON.parse(text));
}

export async function writeHostState(
  ctx: Pick<HostContext, "files">,
  state: HostState,
) {
  await ctx.files.write(
    HOST_STATE_PATH,
    `${JSON.stringify(state, null, 2)}\n`,
    0o600,
  );
}

export function routesOf(state: HostState, slug: string): Route[] {
  return state.routes.filter((route) => route.appSlug === slug);
}

// Runs one state change at a time: deploys, route changes and address repairs all rewrite Caddy.
export function createLock() {
  let tail: Promise<unknown> = Promise.resolve();
  return <T>(fn: () => Promise<T>): Promise<T> => {
    const result = tail.then(fn, fn);
    tail = result.catch(() => undefined);
    return result;
  };
}

export type Lock = ReturnType<typeof createLock>;
