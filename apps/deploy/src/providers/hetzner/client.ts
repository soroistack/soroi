import type { paths as CloudPaths } from "~/providers/hetzner/generated/cloud";
import type { paths as StorageBoxPaths } from "~/providers/hetzner/generated/storage-box";
import type { Priority, RateLimiter } from "~/providers/hetzner/rate-limit";
import {
  createHetznerError,
  failureFromResponse,
} from "~/providers/hetzner/errors";
import { createRateLimiter } from "~/providers/hetzner/rate-limit";

export const CLOUD_API_BASE = "https://api.hetzner.cloud/v1";
export const STORAGE_BOX_API_BASE = "https://api.hetzner.com/v1";

export type HttpMethod = "get" | "post" | "put" | "delete";

export type PathsWith<Paths, M extends HttpMethod> = {
  [P in keyof Paths]: Paths[P] extends Record<M, unknown> ? P : never;
}[keyof Paths];

export type OperationOf<Paths, P extends keyof Paths, M extends HttpMethod> =
  Paths[P] extends Record<M, infer Op> ? Op : never;

type ParametersOf<Op> = Op extends { parameters: infer P } ? P : never;

type PathOption<Op> =
  ParametersOf<Op> extends { path: infer X }
    ? { path: X }
    : { path?: undefined };

type QueryOption<Op> =
  ParametersOf<Op> extends { query: infer Q }
    ? { query: Q }
    : ParametersOf<Op> extends { query?: infer Q }
      ? [NonNullable<Q>] extends [never]
        ? { query?: undefined }
        : { query?: Q }
      : { query?: undefined };

type RequestBodyOf<Op> = Op extends { requestBody?: infer B }
  ? NonNullable<B>
  : never;

type BodyOption<Op> = [RequestBodyOf<Op>] extends [never]
  ? { body?: undefined }
  : RequestBodyOf<Op> extends { content: { "application/json": infer B } }
    ? Op extends { requestBody: unknown }
      ? { body: B }
      : { body?: B }
    : { body?: undefined };

type JsonContent<R> = R extends { content: { "application/json": infer B } }
  ? B
  : undefined;

type ResponsesOf<Op> = Op extends { responses: infer R } ? R : never;

export type ResponseBody<Op> = JsonContent<
  ResponsesOf<Op>[Extract<keyof ResponsesOf<Op>, 200 | 201 | 202 | 204>]
>;

export type RequestOptions<Op> = PathOption<Op> &
  QueryOption<Op> &
  BodyOption<Op> & { priority?: Priority; signal?: AbortSignal };

type OptionsArgs<Op> =
  Partial<RequestOptions<Op>> extends RequestOptions<Op>
    ? [options?: RequestOptions<Op>]
    : [options: RequestOptions<Op>];

type Endpoint<Paths, M extends HttpMethod> = <P extends PathsWith<Paths, M>>(
  path: P,
  ...args: OptionsArgs<OperationOf<Paths, P, M>>
) => Promise<ResponseBody<OperationOf<Paths, P, M>>>;

export interface ApiClient<Paths> {
  get: Endpoint<Paths, "get">;
  post: Endpoint<Paths, "post">;
  put: Endpoint<Paths, "put">;
  delete: Endpoint<Paths, "delete">;
  // A client that shares token, limiter and fetch, with another default priority.
  withPriority: (priority: Priority) => ApiClient<Paths>;
}

export type CloudClient = ApiClient<CloudPaths>;
export type StorageBoxClient = ApiClient<StorageBoxPaths>;

// Response body of a Cloud API operation, for typing raw Hetzner shapes inside providers/hetzner.
export type CloudResponse<
  P extends keyof CloudPaths,
  M extends HttpMethod = "get",
> = ResponseBody<OperationOf<CloudPaths, P, M>>;

export type CloudRequestBody<
  P extends keyof CloudPaths,
  M extends HttpMethod = "post",
> = NonNullable<RequestOptions<OperationOf<CloudPaths, P, M>>["body"]>;

export type StorageBoxResponse<
  P extends keyof StorageBoxPaths,
  M extends HttpMethod = "get",
> = ResponseBody<OperationOf<StorageBoxPaths, P, M>>;

export interface ClientOptions {
  token: string;
  baseUrl?: string;
  rateLimiter?: RateLimiter;
  fetch?: typeof fetch;
  priority?: Priority;
  // Retries after HTTP 429 before the error goes to the caller.
  maxRateLimitRetries?: number;
}

type QueryValue = string | number | boolean | (string | number | boolean)[];

interface RawOptions {
  path?: Record<string, string | number>;
  query?: Record<string, QueryValue | undefined>;
  body?: unknown;
  priority?: Priority;
  signal?: AbortSignal;
}

export function createHetznerClient(options: ClientOptions): CloudClient {
  return createApiClient<CloudPaths>({
    baseUrl: CLOUD_API_BASE,
    ...options,
  });
}

export function createStorageBoxClient(
  options: ClientOptions,
): StorageBoxClient {
  return createApiClient<StorageBoxPaths>({
    baseUrl: STORAGE_BOX_API_BASE,
    ...options,
  });
}

function createApiClient<Paths>(
  options: ClientOptions & { baseUrl: string },
): ApiClient<Paths> {
  const { token } = options;
  const baseUrl = options.baseUrl.replace(/\/+$/, "");
  const doFetch = options.fetch ?? globalThis.fetch;
  const limiter = options.rateLimiter ?? createRateLimiter();
  const maxRetries = options.maxRateLimitRetries ?? 3;

  // Removes the token from text that may reach logs or error messages.
  function redact(text: string) {
    return token === "" ? text : text.replaceAll(token, "[redacted]");
  }

  async function send(
    method: HttpMethod,
    template: string,
    raw: RawOptions,
    defaultPriority: Priority,
  ): Promise<unknown> {
    const path = fillPath(template, raw.path);
    const url = `${baseUrl}${path}${toQueryString(raw.query)}`;
    const priority = raw.priority ?? defaultPriority;
    const headers: Record<string, string> = {
      Authorization: `Bearer ${token}`,
      Accept: "application/json",
    };
    if (raw.body !== undefined) headers["Content-Type"] = "application/json";

    for (let attempt = 0; ; attempt += 1) {
      await limiter.acquire(priority, raw.signal);
      let response: Response;
      try {
        response = await doFetch(url, {
          method: method.toUpperCase(),
          headers,
          body: raw.body === undefined ? undefined : JSON.stringify(raw.body),
          signal: raw.signal,
        });
      } catch (error) {
        throw createHetznerError({
          kind: "network",
          message: redact(
            error instanceof Error ? error.message : "fetch failed",
          ),
          method,
          path,
        });
      }

      const body = await readJson(response);
      if (response.ok) {
        limiter.sync(response.headers);
        if (body.ok) return body.value;
        throw createHetznerError({
          kind: "invalid_response",
          status: response.status,
          method,
          path,
        });
      }

      const failure = failureFromResponse({
        status: response.status,
        body: body.ok ? body.value : null,
        method,
        path,
      });
      if (failure.kind === "api") failure.message = redact(failure.message);

      if (response.status === 429 && attempt < maxRetries) {
        limiter.pauseAfterRateLimit(response.headers);
        continue;
      }
      limiter.sync(response.headers);
      throw createHetznerError(failure);
    }
  }

  function build(defaultPriority: Priority): ApiClient<Paths> {
    function endpoint<M extends HttpMethod>(method: M): Endpoint<Paths, M> {
      return (path, ...args) =>
        send(
          method,
          String(path),
          (args[0] ?? {}) as RawOptions,
          defaultPriority,
        ) as never;
    }
    return {
      get: endpoint("get"),
      post: endpoint("post"),
      put: endpoint("put"),
      delete: endpoint("delete"),
      withPriority: build,
    };
  }

  return build(options.priority ?? "interactive");
}

function fillPath(
  template: string,
  values: Record<string, string | number> = {},
) {
  return template.replace(/\{(\w+)\}/g, (_match, name: string) => {
    const value = values[name];
    if (value === undefined) {
      throw new Error(`Missing path parameter "${name}" for ${template}`);
    }
    return encodeURIComponent(String(value));
  });
}

// Arrays become repeated keys, as Hetzner expects (`id=1&id=2`).
function toQueryString(query: RawOptions["query"]) {
  if (!query) return "";
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value === undefined) continue;
    for (const item of Array.isArray(value) ? value : [value]) {
      params.append(key, String(item));
    }
  }
  const text = params.toString();
  return text === "" ? "" : `?${text}`;
}

async function readJson(
  response: Response,
): Promise<{ ok: true; value: unknown } | { ok: false }> {
  const text = await response.text();
  if (text.trim() === "") return { ok: true, value: undefined };
  try {
    const value: unknown = JSON.parse(text);
    return { ok: true, value };
  } catch {
    return { ok: false };
  }
}
