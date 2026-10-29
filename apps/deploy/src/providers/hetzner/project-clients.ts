import type { RateLimiter } from "~/providers/hetzner/rate-limit";
import { env } from "~/platform/env";
import {
  CLOUD_API_BASE,
  createHetznerClient,
  createStorageBoxClient,
  STORAGE_BOX_API_BASE,
} from "~/providers/hetzner/client";
import { isHetznerError } from "~/providers/hetzner/errors";
import { createRateLimiter } from "~/providers/hetzner/rate-limit";
import { listLocations } from "~/providers/hetzner/resources/locations";

// Hetzner counts the rate limit per project, so all clients of one project share one limiter.
const limiters = new Map<string, RateLimiter>();

function limiterFor(key: string) {
  const existing = limiters.get(key);
  if (existing) return existing;
  const limiter = createRateLimiter();
  limiters.set(key, limiter);
  return limiter;
}

// HETZNER_API_BASE points both APIs at the fake (`pnpm hetzner:fake`). Their paths do not overlap.
export function createProjectClients(input: {
  projectId: string;
  token: string;
}) {
  const override = env.HETZNER_API_BASE;
  return {
    cloud: createHetznerClient({
      token: input.token,
      baseUrl: override || CLOUD_API_BASE,
      rateLimiter: limiterFor(`${input.projectId}:cloud`),
    }),
    storageBox: createStorageBoxClient({
      token: input.token,
      baseUrl: override || STORAGE_BOX_API_BASE,
      rateLimiter: limiterFor(`${input.projectId}:storage-box`),
    }),
  };
}

// Checks a token with one cheap read before Orbit stores it. A read-only token also passes this check.
export async function validateProjectToken(
  token: string,
  options: { fetch?: typeof fetch } = {},
): Promise<{ ok: true } | { ok: false; reason: string }> {
  const client = createHetznerClient({
    token,
    baseUrl: env.HETZNER_API_BASE || CLOUD_API_BASE,
    maxRateLimitRetries: 0,
    fetch: options.fetch,
  });
  try {
    await listLocations(client);
    return { ok: true };
  } catch (error) {
    if (isHetznerError(error) && error.cause.kind === "api") {
      return error.cause.status === 401
        ? { ok: false, reason: "the token is invalid or revoked" }
        : { ok: false, reason: error.cause.message };
    }
    return { ok: false, reason: "Hetzner could not be reached" };
  }
}
