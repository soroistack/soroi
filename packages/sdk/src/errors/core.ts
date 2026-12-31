import type { Frame } from "./stack.js";
import { parseStack } from "./stack.js";
import { cleanAddresses } from "../shared.js";

export type Level = "fatal" | "error" | "warning" | "info";

// Where events go: a DSN from the project's setup page, or a Soroi project key.
export type Target =
  | {
      // https://<key>@<host>/<project>
      dsn: string;
    }
  | {
      // A Soroi project key: pk_... works everywhere, sk_... only on servers.
      key: string | undefined;
      // An Errors project id of the key's workspace. Without it, events go to the key's own project.
      project?: string;
      // The Errors app, e.g. https://errors.example.com for a self-hosted Soroi.
      url?: string;
    };

export type Options = Target & {
  release?: string;
  environment?: string;
  // Set false to turn automatic error reports off, e.g. in tests or by user choice. sendReport still works.
  enabled?: boolean;
  // Change or drop (return null) an event before it is sent.
  beforeSend?: (event: SoroiEvent) => SoroiEvent | null;
  // Logs what the SDK does to the console.
  debug?: boolean;
};

export type User = { id?: string | number; email?: string } | null;

export type RequestLike =
  | Request
  | { method?: string; url?: string; path?: string; headers?: unknown };

export type CaptureContext = {
  request?: RequestLike;
  tags?: Record<string, string>;
  user?: User;
  level?: Level;
};

export type Breadcrumb = {
  category: string;
  message: string;
  level?: Level;
  timestamp?: string;
};

// A bug report that a person writes, e.g. from a "Report a bug" form.
export type Report = {
  message: string;
  email?: string;
  tags?: Record<string, string>;
};

export type SoroiEvent = {
  id: string;
  timestamp: string;
  platform: string;
  sdk: { name: string; version: string };
  level: Level;
  release?: string;
  environment?: string;
  message?: string;
  exception?: { type: string; message: string; frames: Frame[] };
  request?: { method: string; url: string; headers?: Record<string, string> };
  user?: { id?: string | number; email?: string };
  tags: Record<string, string>;
  breadcrumbs: Breadcrumb[];
};

/** @deprecated The old name of SoroiEvent. */
export type HibiEvent = SoroiEvent;

export type Platform = {
  name: string;
  // Browsers must never hold the secret key.
  server: boolean;
  isInApp: (file: string) => boolean;
  addSourceContext: (frames: Frame[]) => Promise<Frame[]>;
  defaultTags: () => Record<string, string>;
  defaultRequest: () => SoroiEvent["request"] | undefined;
  install: () => void;
};

const SDK = { name: "soroi.js", version: "0.2.0" };
const DEFAULT_URL = "https://monitor.soroi.dev";
const MAX_EVENTS_PER_MINUTE = 30;
// Headers that can hold secrets never leave the app.
const SECRET_HEADERS =
  /^(authorization|cookie|set-cookie|x-api-key|x-hibi-key|x-monitor-key|x-soroi-key|proxy-authorization)$|token|secret|signature/i;

// The key goes in the URL for DSN keys and public keys, so browsers send no CORS preflight.
// A secret key goes in a header, so it stays out of URL logs.
type Auth = { key: string; inHeader: boolean };

type State = {
  options: Options;
  endpoint: string;
  auth: Auth;
  platform: Platform;
  user: User;
  tags: Record<string, string>;
  breadcrumbs: Breadcrumb[];
  sentThisMinute: number;
  minuteStartedAt: number;
  pending: Set<Promise<unknown>>;
  captured: WeakSet<object>;
  lastEventId: string | null;
};

let state: State | null = null;

// Where sendReport posts. It is set even when automatic reports are off.
type ReportTarget = {
  endpoint: string;
  auth: Auth;
  options: Options;
  platform: Platform;
};

let reportTarget: ReportTarget | null = null;
let reportsThisMinute = 0;
let reportMinuteStartedAt = 0;

function log(...args: unknown[]) {
  if (state?.options.debug) console.info("[soroi errors]", ...args);
}

export function parseDsn(dsn: string) {
  const match = /^(https?):\/\/([^@/]+)@([^/]+)\/([\w-]+)\/?$/.exec(dsn.trim());
  if (!match) return null;
  const [, scheme, key, host, project] = match;
  return {
    key: key ?? "",
    endpoint: `${scheme}://${host}/api/${project}/events`,
    reportsEndpoint: `${scheme}://${host}/api/${project}/reports`,
  };
}

type Resolved = { events: string; reports: string; auth: Auth };

function withQuery(url: string, query: Record<string, string | undefined>) {
  const params = Object.entries(query).filter(
    (entry): entry is [string, string] => Boolean(entry[1]),
  );
  if (params.length === 0) return url;
  return `${url}?${new URLSearchParams(params).toString()}`;
}

// Returns the endpoints, or the reason the options cannot send anything.
export function resolveTarget(
  options: Target,
  server: boolean,
): Resolved | string {
  if ("dsn" in options) {
    const parsed = parseDsn(options.dsn ?? "");
    if (!parsed) {
      return `The DSN "${options.dsn}" is not valid. Copy it from the project's setup page.`;
    }
    return {
      events: parsed.endpoint,
      reports: parsed.reportsEndpoint,
      auth: { key: parsed.key, inHeader: false },
    };
  }
  const key = options.key?.trim();
  if (!key) return "No Soroi project key. Errors sends nothing.";
  const secret = key.startsWith("sk_");
  if (secret && !server) {
    return "This is the secret key. Browser code must use the public key (pk_...). Errors sends nothing.";
  }
  if (!secret && !key.startsWith("pk_")) {
    return "A Soroi project key starts with pk_ or sk_. Copy it from Soroi Account.";
  }
  const base = (options.url ?? DEFAULT_URL).replace(/\/+$/, "");
  const query = { project: options.project };
  return {
    events: withQuery(`${base}/api/sdk/events`, query),
    reports: withQuery(`${base}/api/sdk/reports`, query),
    auth: { key, inHeader: secret },
  };
}

export function post(url: string, auth: Auth, body: string, keepalive = false) {
  // text/plain keeps the browser from sending a CORS preflight first.
  const headers: Record<string, string> = { "Content-Type": "text/plain" };
  if (auth.inHeader) headers["X-Soroi-Key"] = auth.key;
  const target = auth.inHeader
    ? url
    : `${url}${url.includes("?") ? "&" : "?"}key=${encodeURIComponent(auth.key)}`;
  return fetch(target, { method: "POST", headers, body, keepalive });
}

export function setupClient(options: Options, platform: Platform) {
  const resolved = resolveTarget(options, platform.server);
  if (typeof resolved === "string") {
    console.warn(`[soroi errors] ${resolved}`);
    return;
  }
  reportTarget = {
    endpoint: resolved.reports,
    auth: resolved.auth,
    options,
    platform,
  };
  if (options.enabled === false) {
    state = null;
    return;
  }
  // init() can run twice, e.g. with hot reload. The second call only updates the options.
  const firstInit = state === null;
  state = {
    options,
    endpoint: resolved.events,
    auth: resolved.auth,
    platform,
    user: state?.user ?? null,
    tags: state?.tags ?? {},
    breadcrumbs: state?.breadcrumbs ?? [],
    sentThisMinute: 0,
    minuteStartedAt: Date.now(),
    pending: state?.pending ?? new Set(),
    captured: state?.captured ?? new WeakSet(),
    lastEventId: state?.lastEventId ?? null,
  };
  if (firstInit) platform.install();
  log("ready", resolved.events);
}

export function isEnabled() {
  return state !== null;
}

export function setUser(user: User) {
  if (state) state.user = user;
}

export function setTag(key: string, value: string) {
  if (state) state.tags[key] = value;
}

export function addBreadcrumb(crumb: Breadcrumb) {
  if (!state) return;
  state.breadcrumbs.push({
    ...crumb,
    message: cleanAddresses(crumb.message),
    timestamp: crumb.timestamp ?? new Date().toISOString(),
  });
  if (state.breadcrumbs.length > 50) state.breadcrumbs.shift();
}

function headersOf(source: unknown): Record<string, string> {
  const result: Record<string, string> = {};
  const add = (name: string, value: unknown) => {
    if (typeof value !== "string" || SECRET_HEADERS.test(name)) return;
    result[name.toLowerCase()] = value.slice(0, 500);
  };
  if (!source || typeof source !== "object") return result;
  if (
    typeof (source as Headers).forEach === "function" &&
    typeof (source as Headers).get === "function"
  ) {
    (source as Headers).forEach((value, name) => add(name, value));
  } else {
    for (const [name, value] of Object.entries(source)) {
      add(name, Array.isArray(value) ? value.join(", ") : value);
    }
  }
  return result;
}

function toRequest(
  request: RequestLike | undefined,
): SoroiEvent["request"] | undefined {
  if (!request) return undefined;
  const url =
    ("url" in request && request.url) ||
    ("path" in request && request.path) ||
    "";
  return {
    method: (request.method ?? "GET").toUpperCase(),
    url: String(url),
    headers: headersOf(request.headers),
  };
}

function toError(value: unknown): Error {
  if (value instanceof Error) return value;
  if (value && typeof value === "object" && "message" in value) {
    const error = new Error(String((value as { message: unknown }).message));
    error.name = String((value as { name?: unknown }).name ?? "Error");
    return error;
  }
  const error = new Error(
    typeof value === "string" ? value : JSON.stringify(value),
  );
  error.name = "NonErrorThrown";
  return error;
}

function rateLimited(current: State) {
  const now = Date.now();
  if (now - current.minuteStartedAt > 60_000) {
    current.minuteStartedAt = now;
    current.sentThisMinute = 0;
  }
  current.sentThisMinute++;
  return current.sentThisMinute > MAX_EVENTS_PER_MINUTE;
}

// The fields of an event that can hold an address. The source lines around an error stay as they are.
const ADDRESS_FIELDS = new Set(["url", "referer", "message", "file"]);

async function send(current: State, event: SoroiEvent) {
  const final = current.options.beforeSend
    ? current.options.beforeSend(event)
    : event;
  if (!final) return;
  const body = JSON.stringify(final, (key, value: unknown) =>
    ADDRESS_FIELDS.has(key) && typeof value === "string"
      ? cleanAddresses(value)
      : value,
  );
  try {
    const response = await post(
      current.endpoint,
      current.auth,
      body,
      body.length < 60_000,
    );
    log("sent", final.exception?.type ?? final.message, response.status);
  } catch (error) {
    log("could not send", error);
  }
}

function track(promise: Promise<unknown>) {
  if (!state) return;
  const pending = state.pending;
  pending.add(promise);
  void promise.finally(() => pending.delete(promise));
}

async function buildEvent(
  current: State,
  base: Pick<SoroiEvent, "level"> & Partial<SoroiEvent>,
  context: CaptureContext | undefined,
): Promise<SoroiEvent> {
  const user = context?.user ?? current.user;
  return {
    id: crypto.randomUUID().replaceAll("-", ""),
    timestamp: new Date().toISOString(),
    platform: current.platform.name,
    sdk: SDK,
    release: current.options.release,
    environment: current.options.environment,
    request: toRequest(context?.request) ?? current.platform.defaultRequest(),
    user: user ?? undefined,
    tags: {
      ...current.platform.defaultTags(),
      ...current.tags,
      ...context?.tags,
    },
    breadcrumbs: current.breadcrumbs.slice(),
    ...base,
  };
}

// Returns the event id, or null when the SDK is off or the error was already sent.
function clientErrorStatus(value: unknown) {
  const status = (value as { status?: unknown } | null)?.status;
  return typeof status === "number" && status >= 400 && status < 500;
}

export function captureException(
  value: unknown,
  context?: CaptureContext,
): string | null {
  const current = state;
  if (!current) return null;
  // A server answered a bad request with a 4xx, like h3 does for a malformed URL. That is not a bug.
  if (context?.request && clientErrorStatus(value)) return null;
  const error = toError(value);
  // The same error often reaches two handlers, e.g. a framework hook and the global one.
  if (current.captured.has(error)) return null;
  current.captured.add(error);
  if (rateLimited(current)) return null;
  const id = crypto.randomUUID().replaceAll("-", "");
  current.lastEventId = id;
  const work = (async () => {
    const frames = await current.platform
      .addSourceContext(parseStack(error.stack, current.platform.isInApp))
      .catch(() => parseStack(error.stack, current.platform.isInApp));
    const event = await buildEvent(
      current,
      {
        id,
        level: context?.level ?? "error",
        exception: {
          type: error.name || "Error",
          message: error.message,
          frames,
        },
      },
      context,
    );
    await send(current, event);
  })();
  track(work);
  return id;
}

export function captureMessage(
  message: string,
  level: Level = "info",
  context?: CaptureContext,
) {
  const current = state;
  if (!current || rateLimited(current)) return null;
  const id = crypto.randomUUID().replaceAll("-", "");
  if (level === "fatal" || level === "error") current.lastEventId = id;
  track(
    buildEvent(current, { id, level, message }, context).then((event) =>
      send(current, event),
    ),
  );
  return id;
}

// The id of the last error event, or null. Bug reports link to it.
export function lastEventId() {
  return state?.lastEventId ?? null;
}

// Sends a bug report that a person wrote. It works even when automatic reports are off.
// Resolves true when Soroi Monitor stored it. It never throws.
export async function sendReport(report: Report): Promise<boolean> {
  const target = reportTarget;
  const message = report.message?.trim();
  if (!target || !message) return false;
  const now = Date.now();
  if (now - reportMinuteStartedAt > 60_000) {
    reportMinuteStartedAt = now;
    reportsThisMinute = 0;
  }
  if (++reportsThisMinute > 5) return false;
  const body = JSON.stringify({
    message,
    email: report.email?.trim() || undefined,
    release: target.options.release,
    environment: target.options.environment,
    platform: target.platform.name,
    sdk: SDK,
    tags: {
      ...target.platform.defaultTags(),
      ...state?.tags,
      ...report.tags,
    },
    breadcrumbs: state?.breadcrumbs.slice() ?? [],
    lastEventId: state?.lastEventId ?? undefined,
  });
  try {
    // Pending error events go first, so the report can link to the last one.
    await flush(2000);
    const response = await post(target.endpoint, target.auth, body);
    log("sent report", response.status);
    return response.ok;
  } catch (error) {
    log("could not send the report", error);
    return false;
  }
}

// Waits until queued events are sent. Call it before a serverless function or a script ends.
export async function flush(timeoutMs = 2000): Promise<boolean> {
  if (!state || state.pending.size === 0) return true;
  const all = Promise.allSettled(state.pending).then(() => true);
  const timeout = new Promise<boolean>((resolve) =>
    setTimeout(() => resolve(false), timeoutMs),
  );
  return Promise.race([all, timeout]);
}

// Wraps a fetch-style handler (Bun.serve, Hono, Deno, TanStack Start, Remix): errors are sent, then thrown again.
export function wrapHandler<Args extends unknown[], Result>(
  handler: (request: Request, ...rest: Args) => Result | Promise<Result>,
) {
  return async (request: Request, ...rest: Args): Promise<Result> => {
    try {
      return await handler(request, ...rest);
    } catch (error) {
      captureException(error, { request });
      throw error;
    }
  };
}

// For Next.js instrumentation.ts: export const onRequestError = Errors.captureRequestError
export function captureRequestError(error: unknown, request?: RequestLike) {
  captureException(error, { request });
}

type NextFunction = (error?: unknown) => void;

// Express and Connect: app.use(Errors.expressErrorHandler()) after all routes.
export function expressErrorHandler() {
  return (
    error: unknown,
    request: {
      method?: string;
      originalUrl?: string;
      url?: string;
      headers?: unknown;
    },
    _response: unknown,
    next: NextFunction,
  ) => {
    captureException(error, {
      request: {
        method: request.method,
        url: request.originalUrl ?? request.url,
        headers: request.headers,
      },
    });
    next(error);
  };
}
