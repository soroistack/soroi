import type { Clock } from "~/providers/hetzner/clock";
import type { Reply, Route } from "~/providers/hetzner/fake/fake-http";
import { systemClock } from "~/providers/hetzner/clock";
import { certificateRoutes } from "~/providers/hetzner/fake/certificate-routes";
import { fail } from "~/providers/hetzner/fake/fake-http";
import { createFakeEngine } from "~/providers/hetzner/fake/fake-state";
import { loadBalancerRoutes } from "~/providers/hetzner/fake/load-balancer-routes";
import { networkingRoutes } from "~/providers/hetzner/fake/network-routes";
import { resourceRoutes } from "~/providers/hetzner/fake/resource-routes";
import { serverRoutes } from "~/providers/hetzner/fake/server-routes";
import { storageBoxRoutes } from "~/providers/hetzner/fake/storage-box-routes";
import { storageRoutes } from "~/providers/hetzner/fake/storage-routes";
import { zoneRoutes } from "~/providers/hetzner/fake/zone-routes";

export type FakeHetzner = ReturnType<typeof createFakeHetzner>;

export interface FakeRequestLog {
  method: string;
  path: string;
  query: string;
}

// Storage Box routes come first: "/storage_boxes/actions" must win over "/storage_boxes/{id}".
const ROUTES: Route[] = [
  ...storageBoxRoutes,
  ...zoneRoutes,
  ...loadBalancerRoutes,
  ...certificateRoutes,
  ...serverRoutes,
  ...resourceRoutes,
  ...storageRoutes,
  ...networkingRoutes,
];
const HOUR_MS = 3_600_000;

// An in-memory Hetzner Cloud and Storage Box API. Pass `fake.fetch` to the client, or serve `fake.handle` over HTTP.
export function createFakeHetzner(
  options: {
    clock?: Clock;
    // When set, only this Bearer token is accepted. Otherwise any non-empty token works.
    token?: string;
    rateLimit?: number;
    actionDurationMs?: number;
    seed?: boolean;
    firstId?: number;
    // Path prefix in front of the API paths, such as "/v1".
    basePath?: string;
  } = {},
) {
  const clock = options.clock ?? systemClock;
  const limit = options.rateLimit ?? 3600;
  const basePath = options.basePath ?? "/v1";
  const engine = createFakeEngine({
    clock,
    actionDurationMs: options.actionDurationMs ?? 5000,
    seed: options.seed ?? true,
    firstId: options.firstId,
  });
  const injected: Reply[] = [];
  const requests: FakeRequestLog[] = [];
  let remaining = limit;
  let lastRefill = clock.now();

  function takeRateLimitSlot() {
    const now = clock.now();
    remaining = Math.min(
      limit,
      remaining + ((now - lastRefill) * limit) / HOUR_MS,
    );
    lastRefill = now;
    if (remaining < 1) return false;
    remaining -= 1;
    return true;
  }

  function rateLimitHeaders() {
    const missing = limit - remaining;
    return {
      "RateLimit-Limit": String(limit),
      "RateLimit-Remaining": String(Math.floor(remaining)),
      "RateLimit-Reset": String(
        Math.ceil((clock.now() + (missing * HOUR_MS) / limit) / 1000),
      ),
    };
  }

  function route(method: string, path: string) {
    const parts = path.split("/").filter(Boolean);
    for (const candidate of ROUTES) {
      if (candidate.method !== method) continue;
      const pattern = candidate.path.split("/").filter(Boolean);
      if (pattern.length !== parts.length) continue;
      const params: Record<string, string> = {};
      const matches = pattern.every((segment, index) => {
        const part = parts[index] ?? "";
        const name = /^\{(\w+)\}$/.exec(segment)?.[1];
        if (name === undefined) return segment === part;
        params[name] = decodeURIComponent(part);
        return true;
      });
      if (matches) return { route: candidate, params };
    }
    return null;
  }

  function authorized(request: Request) {
    const header = request.headers.get("authorization") ?? "";
    const token = header.startsWith("Bearer ") ? header.slice(7) : "";
    return options.token === undefined ? token !== "" : token === options.token;
  }

  async function dispatch(request: Request): Promise<Reply> {
    if (!authorized(request)) {
      return fail(401, "unauthorized", "unable to authenticate");
    }
    if (!takeRateLimitSlot()) {
      return fail(
        429,
        "rate_limit_exceeded",
        "limit of requests per hour reached",
      );
    }
    const next = injected.shift();
    if (next) return next;

    const url = new URL(request.url);
    const path = url.pathname.startsWith(basePath)
      ? url.pathname.slice(basePath.length)
      : url.pathname;
    requests.push({ method: request.method, path, query: url.search });
    const match = route(request.method, path);
    if (!match)
      return fail(404, "not_found", `no route for ${request.method} ${path}`);

    const text = await request.text();
    let body: unknown = undefined;
    if (text !== "") {
      try {
        body = JSON.parse(text);
      } catch {
        return fail(400, "json_error", "request body is not valid JSON");
      }
    }
    engine.settle();
    const reply = match.route.handle({
      params: match.params,
      query: url.searchParams,
      body,
      engine,
    });
    engine.settle();
    return reply;
  }

  async function handle(request: Request): Promise<Response> {
    const reply = await dispatch(request);
    const headers = new Headers(rateLimitHeaders());
    if (reply.body === undefined)
      return new Response(null, { status: reply.status, headers });
    headers.set("Content-Type", "application/json");
    return new Response(JSON.stringify(reply.body), {
      status: reply.status,
      headers,
    });
  }

  return {
    handle,
    fetch: ((input: RequestInfo | URL, init?: RequestInit) =>
      handle(new Request(input, init))) as typeof fetch,
    state: engine.state,
    requests,
    // Answers the next authorized request with this reply instead of routing it.
    failNext(reply: {
      status: number;
      code: Parameters<typeof fail>[1];
      message: string;
    }) {
      injected.push(fail(reply.status, reply.code, reply.message));
    },
    setRemaining(value: number) {
      remaining = value;
      lastRefill = clock.now();
    },
    // Puts a server type in or out of stock in one location.
    setServerTypeStock(
      serverType: string,
      location: string,
      available: boolean,
    ) {
      engine.state.serverTypeStock[`${serverType}:${location}`] = available;
    },
  };
}
