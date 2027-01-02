import { createHash } from "node:crypto";
import type { ApiRead, Endpoint } from "./reading/read-api.ts";

declare const PAGE_JS: string;
declare const PAGE_CSS: string;

export interface Settings<Request> {
  name: string;
  about?: string;
  access?: "local" | "everybody" | ((request: Request) => boolean | Promise<boolean>);
  routes?: string[];
  servers?: { name?: string; url: string; live?: boolean }[];
  signIn?: string;
  doc?: object;
}

export interface Page {
  status: number;
  headers: Record<string, string>;
  body: string;
}

export const SAVED_FILE = "soroi-apis.json";

const FOREVER = "public, max-age=31536000, immutable";
const version = (text: string) => createHash("sha256").update(text).digest("hex").slice(0, 12);

export async function docsPage<Request>(settings: Settings<Request>, request: Request, path: string, origin: string): Promise<Page | undefined> {
  if (!(await isOpen(settings, request))) return undefined;
  const [, base = "", file] = /^(.*?)\/*(apis\.(?:js|css|json))?$/.exec(path) ?? [];
  if (file === "apis.js") return { status: 200, headers: { "content-type": "text/javascript; charset=utf-8", "cache-control": FOREVER }, body: PAGE_JS };
  if (file === "apis.css") return { status: 200, headers: { "content-type": "text/css; charset=utf-8", "cache-control": FOREVER }, body: PAGE_CSS };
  if (file === "apis.json") {
    const headers = { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" };
    try {
      return { status: 200, headers, body: JSON.stringify(await docOf(settings, origin)) };
    } catch (error) {
      console.error("Soroi APIs could not open the docs.", error);
      return { status: 500, headers, body: "{}" };
    }
  }
  return { status: 200, headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-cache" }, body: html(settings.name, base) };
}

let isTold = false;

async function isOpen<Request>({ access = "local" }: Settings<Request>, request: Request): Promise<boolean> {
  if (typeof access === "function") return access(request);
  if (access === "everybody" || isLocal()) return true;
  if (!isTold) console.info('Soroi APIs: the docs are closed. They open when NODE_ENV is "development", or with access: "everybody".');
  isTold = true;
  return false;
}

function isLocal(): boolean {
  return process.env.NODE_ENV === "development" || process.env.NODE_ENV === "test";
}

let readOnce: Promise<ApiRead> | undefined;

async function apiOf(doc: object | undefined): Promise<ApiRead> {
  if (isLocal()) return readNow();
  if (doc) return doc as ApiRead;
  readOnce ??= readSaved();
  return readOnce;
}

async function readNow(): Promise<ApiRead> {
  const { readApi } = await import("./reading/read-api.ts");
  return readApi(process.cwd());
}

async function readSaved(): Promise<ApiRead> {
  const { readFile } = await import("node:fs/promises");
  const text = await readFile(`${process.cwd()}/${SAVED_FILE}`, "utf8").catch(() => {
    throw new Error(`There is no ${SAVED_FILE} in ${process.cwd()}. Run "npx soroi-apis build" before you deploy.`);
  });
  return JSON.parse(text) as ApiRead;
}

async function docOf<Request>({ name, about, servers, signIn, routes, doc }: Settings<Request>, origin: string): Promise<object> {
  const { headers, values, endpoints } = await apiOf(doc);
  return {
    name,
    about,
    servers: servers ?? [{ url: origin }],
    headers,
    values: (values ?? []).map((value) => ({ ...value, about: signIn })),
    endpoints: endpoints.filter((endpoint) => isListed(endpoint, routes)),
  };
}

function isListed({ path }: Endpoint, routes: string[] = []): boolean {
  const fits = (pattern: string) => {
    const parts = pattern.split("*").map((part) => part.replaceAll(/[.+?^${}()|[\]\\]/g, "\\$&"));
    return new RegExp(`^${parts.join(".*")}$`).test(path);
  };
  const shown = routes.filter((pattern) => !pattern.startsWith("!"));
  const hidden = routes.filter((pattern) => pattern.startsWith("!")).map((pattern) => pattern.slice(1));
  return (shown.length === 0 || shown.some(fits)) && !hidden.some(fits);
}

function escaped(text: string): string {
  return text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll('"', "&quot;");
}

function html(name: string, base: string): string {
  const at = escaped(base);
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light dark">
<title>${escaped(name)}</title>
<link rel="stylesheet" href="${at}/apis.css?v=${version(PAGE_CSS)}">
<script type="module" src="${at}/apis.js?v=${version(PAGE_JS)}"></script>
</head>
<body>
<div id="soroi-apis" data-doc="${at}/apis.json"></div>
</body>
</html>
`;
}
