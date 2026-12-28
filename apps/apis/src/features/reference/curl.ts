import type { Param } from "~/features/api-doc/api-doc";

export interface CallEndpoint {
  method: string;
  path: string;
  auth?: boolean;
  params?: (Pick<Param, "name" | "in"> &
    Partial<Pick<Param, "required" | "example">>)[];
  body?: { type?: string; example?: unknown };
}

export interface CallOptions {
  // Without a server the command says $API_URL.
  server?: string;
  // The headers that go with every endpoint that has auth.
  headers: Record<string, string>;
  // What a step or case sets itself. The rest comes from the examples.
  params?: Record<string, unknown>;
  body?: unknown;
  auth?: boolean;
}

const PLACEHOLDER = /\{\{\s*([^{}]+?)\s*\}\}/g;

// {{orderId}} becomes the shell variable $ORDER_ID.
export function variableName(name: string) {
  return name
    .replaceAll(/([a-z0-9])([A-Z])/g, "$1_$2")
    .replaceAll(/[^A-Za-z0-9]+/g, "_")
    .toUpperCase();
}

function quote(text: string) {
  if (text.search(PLACEHOLDER) === -1)
    return `'${text.replaceAll("'", "'\\''")}'`;
  const parts = text.split(PLACEHOLDER);
  const inside = parts.map((part, index) => {
    if (index % 2 === 0) return part.replaceAll(/[\\"$`]/g, "\\$&");
    const name = variableName(part);
    return /^\w/.test(parts[index + 1] ?? "") ? `\${${name}}` : `$${name}`;
  });
  return `"${inside.join("")}"`;
}

// Escapes for an address, but keeps the {{names}}.
function encode(value: unknown) {
  return String(value)
    .split(/(\{\{[^{}]+\}\})/)
    .map((part, index) => (index % 2 ? part : encodeURIComponent(part)))
    .join("");
}

function plain(value: unknown) {
  return typeof value === "string" ? value : JSON.stringify(value);
}

function bodyLines(type: string | undefined, body: unknown) {
  if (body === undefined) return [];
  const entries =
    body && typeof body === "object" && !Array.isArray(body)
      ? Object.entries(body)
      : null;
  if (type === "multipart" && entries)
    return entries.map(
      ([key, value]) => `-F ${quote(`${key}=${plain(value)}`)}`,
    );
  if (type === "form" && entries)
    return entries.map(
      ([key, value]) => `--data-urlencode ${quote(`${key}=${plain(value)}`)}`,
    );
  if (type === "text" || type === "form" || type === "multipart")
    return [`--data-binary ${quote(plain(body))}`];
  return [`-d ${quote(JSON.stringify(body, null, 2))}`];
}

/** The curl command for a call, ready for a terminal. */
export function curlFor(endpoint: CallEndpoint, options: CallOptions) {
  const set = options.params ?? {};
  const params = endpoint.params ?? [];
  const used = params
    .filter((param) => param.required || param.name in set)
    .map((param) => ({
      name: param.name,
      in: param.in,
      value: set[param.name] ?? param.example ?? `{{${param.name}}}`,
    }));

  const path = endpoint.path.replaceAll(/\{([^{}]+)\}/g, (_, name: string) => {
    const param = params.find(
      (item) => item.in === "path" && item.name === name,
    );
    return encode(set[name] ?? param?.example ?? `{{${name}}}`);
  });
  const query = used
    .filter((param) => param.in === "query")
    .map((param) => `${encodeURIComponent(param.name)}=${encode(param.value)}`)
    .join("&");
  const base = (options.server ?? "{{API_URL}}").replace(/\/+$/, "");
  const url = `${base}${path}${query && (path.includes("?") ? "&" : "?")}${query}`;

  const headers = {
    ...((options.auth ?? endpoint.auth) ? options.headers : {}),
    ...Object.fromEntries(
      used
        .filter((param) => param.in === "header")
        .map((param) => [param.name, String(param.value)]),
    ),
  };
  const type = endpoint.body?.type;
  const body = options.body ?? endpoint.body?.example;
  if (body !== undefined && (!type || type === "json"))
    headers["Content-Type"] = "application/json";
  if (body !== undefined && type === "text")
    headers["Content-Type"] = "text/plain";

  const verb =
    endpoint.method === "GET"
      ? ""
      : endpoint.method === "HEAD"
        ? "-I "
        : `-X ${endpoint.method} `;
  return [
    `curl ${verb}${quote(url)}`,
    ...Object.entries(headers).map(
      ([name, value]) => `-H ${quote(`${name}: ${value}`)}`,
    ),
    ...bodyLines(type, body),
  ].join(" \\\n  ");
}
