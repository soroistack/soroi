import type { Frame } from "./stack";
import { parseStack } from "./stack";

export type Level = "fatal" | "error" | "warning" | "info";

export type Options = {
  // From the project's setup page: https://<key>@<host>/<project>
  dsn: string;
  release?: string;
  environment?: string;
  // Set false to turn automatic error reports off, e.g. in tests or by user choice. sendReport still works.
  enabled?: boolean;
  // Change or drop (return null) an event before it is sent.
  beforeSend?: (event: HibiEvent) => HibiEvent | null;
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

export type HibiEvent = {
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

export type Platform = {
  name: string;
  isInApp: (file: string) => boolean;
  addSourceContext: (frames: Frame[]) => Promise<Frame[]>;
  defaultTags: () => Record<string, string>;
  defaultRequest: () => HibiEvent["request"] | undefined;
  install: () => void;
};

const SDK = { name: "hibi.js", version: "0.1.0" };
const MAX_EVENTS_PER_MINUTE = 30;
// Headers that can hold secrets never leave the app.
const SECRET_HEADERS =
  /^(authorization|cookie|set-cookie|x-api-key|x-hibi-key|proxy-authorization)$/i;

type State = {
  options: Options;
  endpoint: string;
  key: string;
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
  key: string;
  options: Options;
  platform: Platform;
};

let reportTarget: ReportTarget | null = null;
let reportsThisMinute = 0;
let reportMinuteStartedAt = 0;

function log(...args: unknown[]) {
  if (state?.options.debug) console.info("[hibi]", ...args);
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

export function setupClient(options: Options, platform: Platform) {
  const parsed = parseDsn(options.dsn ?? "");
  if (!parsed) {
    console.warn(
      `[hibi] The DSN "${options.dsn}" is not valid. Copy it from the project's setup page.`,
    );
    return;
  }
  reportTarget = {
    endpoint: parsed.reportsEndpoint,
    key: parsed.key,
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
    endpoint: parsed.endpoint,
    key: parsed.key,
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
  log("ready", parsed.endpoint);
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
): HibiEvent["request"] | undefined {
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

async function send(current: State, event: HibiEvent) {
  const final = current.options.beforeSend
    ? current.options.beforeSend(event)
    : event;
  if (!final) return;
  const body = JSON.stringify(final);
  try {
    // text/plain keeps the browser from sending a CORS preflight first.
    const response = await fetch(
      `${current.endpoint}?key=${encodeURIComponent(current.key)}`,
      {
        method: "POST",
        headers: { "Content-Type": "text/plain" },
        body,
        keepalive: body.length < 60_000,
      },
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
  base: Pick<HibiEvent, "level"> & Partial<HibiEvent>,
  context: CaptureContext | undefined,
): Promise<HibiEvent> {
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
export function captureException(
  value: unknown,
  context?: CaptureContext,
): string | null {
  const current = state;
  if (!current) return null;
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
// Resolves true when Soroi Errors stored it. It never throws.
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
    const response = await fetch(
      `${target.endpoint}?key=${encodeURIComponent(target.key)}`,
      { method: "POST", headers: { "Content-Type": "text/plain" }, body },
    );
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

// For Next.js instrumentation.ts: export const onRequestError = Hibi.captureRequestError
export function captureRequestError(error: unknown, request?: RequestLike) {
  captureException(error, { request });
}

type NextFunction = (error?: unknown) => void;

// Express and Connect: app.use(Hibi.expressErrorHandler()) after all routes.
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
