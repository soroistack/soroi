import type { HetznerErrorCode } from "~/providers/hetzner/errors";
import type { FakeEngine } from "~/providers/hetzner/fake/fake-state";

export interface Reply {
  status: number;
  body?: unknown;
}

export interface RouteContext {
  params: Record<string, string>;
  query: URLSearchParams;
  body: unknown;
  engine: FakeEngine;
}

export interface Route {
  method: "GET" | "POST" | "PUT" | "DELETE";
  path: string;
  handle: (context: RouteContext) => Reply;
}

export function ok(body: unknown, status = 200): Reply {
  return { status, body };
}

export function fail(
  status: number,
  code: Exclude<HetznerErrorCode, "unknown">,
  message: string,
  details: unknown = null,
): Reply {
  return { status, body: { error: { code, message, details } } };
}

export function notFound(what: string) {
  return fail(404, "not_found", `${what} not found`);
}

export function invalidInput(field: string, message: string) {
  return fail(
    422,
    "invalid_input",
    `invalid input in field '${field}': ${message}`,
    {
      fields: [{ name: field, messages: [message] }],
    },
  );
}

export function numericParam(context: RouteContext, name: string) {
  const value = Number(context.params[name]);
  return Number.isInteger(value) ? value : null;
}

// Applies page and per_page like Hetzner: default 25, maximum 50, invalid values fall back.
export function paginate<T>(
  key: string,
  items: T[],
  query: URLSearchParams,
): Reply {
  const page = positiveInt(query.get("page")) ?? 1;
  const requested = positiveInt(query.get("per_page"));
  const perPage = requested !== null && requested <= 50 ? requested : 25;
  const lastPage = Math.max(1, Math.ceil(items.length / perPage));
  const slice = items.slice((page - 1) * perPage, page * perPage);
  return ok({
    [key]: structuredClone(slice),
    meta: {
      pagination: {
        page,
        per_page: perPage,
        previous_page: page > 1 ? page - 1 : null,
        next_page: page < lastPage ? page + 1 : null,
        last_page: lastPage,
        total_entries: items.length,
      },
    },
  });
}

// Filters by `name` and by a simple label selector: `k=v`, `k==v`, `k!=v`, `k` and `!k`, joined by commas.
export function filterListed<
  T extends { name?: string | null; labels?: Record<string, string> },
>(items: T[], query: URLSearchParams) {
  const name = query.get("name");
  const selector = query.get("label_selector");
  return items.filter(
    (item) =>
      (name === null || item.name === name) &&
      (selector === null || matchesSelector(item.labels ?? {}, selector)),
  );
}

function matchesSelector(labels: Record<string, string>, selector: string) {
  return selector
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean)
    .every((part) => {
      const notEqual = part.split("!=");
      if (notEqual.length === 2)
        return labels[notEqual[0] ?? ""] !== notEqual[1];
      const equal = part.split(/==?/);
      if (equal.length === 2) return labels[equal[0] ?? ""] === equal[1];
      if (part.startsWith("!")) return !(part.slice(1) in labels);
      return part in labels;
    });
}

function positiveInt(value: string | null) {
  if (value === null) return null;
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : null;
}
