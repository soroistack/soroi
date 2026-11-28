import { afterAll } from "bun:test";
import { type AuthConfig, type EmailMessage, bunSql, createAuth, password } from "../src/index.js";

export const DATABASE_URL = process.env.TEST_DATABASE_URL ?? "postgres://localhost/kaarel_auth_test";
export const URL_BASE = "https://app.example.test";

const sql = new Bun.SQL(DATABASE_URL);
const schemas: string[] = [];

afterAll(async () => {
  for (const schema of schemas) await sql.unsafe(`drop schema if exists "${schema}" cascade`);
});

export function setup<const C extends Partial<AuthConfig>>(overrides: C = {} as C) {
  const schema = `t_${crypto.randomUUID().replace(/-/g, "").slice(0, 12)}`;
  schemas.push(schema);
  const sent: EmailMessage[] = [];
  const base: AuthConfig = {
    url: URL_BASE,
    secret: "test-secret-that-is-at-least-32-characters-long",
    db: bunSql(sql),
    schema,
    methods: [password()],
    email: { from: "Test <no-reply@example.test>", send: async (message: EmailMessage) => void sent.push(message) },
  };
  const auth = createAuth({ ...base, ...overrides } as AuthConfig & C);
  return { auth, sent, schema, sql, lastLink: () => linkFrom(sent.at(-1)) };
}

export function linkFrom(message: EmailMessage | undefined): { url: string; token: string } {
  const url = message?.text.match(/https?:\/\/\S+/)?.[0];
  if (!url) throw new Error(`no link in e-mail: ${message?.text}`);
  return { url, token: new URL(url).searchParams.get("token") ?? "" };
}

type WithRequest = { withRequest(request: Request): { headers: Headers } };

/** A cookie jar that sends same-origin requests, like a browser on the app's own pages. */
export class Browser<A extends WithRequest & { handler(request: Request): Promise<Response> }> {
  jar = new Map<string, string>();
  constructor(
    private auth: A,
    public origin = URL_BASE,
    public ip = "203.0.113.1",
  ) {}

  request(path = "/", init: RequestInit = {}): Request {
    const headers = new Headers(init.headers);
    if (this.jar.size) headers.set("cookie", [...this.jar].map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join("; "));
    if ((init.method ?? "GET") !== "GET" && !headers.has("origin")) headers.set("origin", this.origin);
    headers.set("x-forwarded-for", this.ip);
    return new Request(new URL(path, URL_BASE), { ...init, headers });
  }

  absorb(headers: Headers) {
    for (const line of headers.getSetCookie()) {
      const [pair, ...attributes] = line.split("; ");
      const index = pair!.indexOf("=");
      const name = pair!.slice(0, index);
      const value = decodeURIComponent(pair!.slice(index + 1));
      if (attributes.includes("Max-Age=0") || !value) this.jar.delete(name);
      else this.jar.set(name, value);
    }
  }

  /** Runs one API call as a POST from the app's own page. */
  async call<T>(fn: (api: ReturnType<A["withRequest"]>) => Promise<T>, init: RequestInit = { method: "POST" }): Promise<T> {
    const api = this.auth.withRequest(this.request("/", init)) as ReturnType<A["withRequest"]>;
    const result = await fn(api);
    this.absorb(api.headers);
    await (this.auth as unknown as { settled(): Promise<void> }).settled();
    return result;
  }

  async get(path: string): Promise<Response> {
    const response = await this.auth.handler(this.request(path));
    this.absorb(response.headers);
    await (this.auth as unknown as { settled(): Promise<void> }).settled();
    return response;
  }

  async post(path: string, init: RequestInit = {}): Promise<Response> {
    const response = await this.auth.handler(this.request(path, { method: "POST", ...init }));
    this.absorb(response.headers);
    return response;
  }
}

/** Replaces fetch for the duration of a test. Returns a restore function. */
export function mockFetch(handler: (url: URL, init: RequestInit) => Response | Promise<Response>): () => void {
  const original = globalThis.fetch;
  globalThis.fetch = (async (input: RequestInfo | URL, init: RequestInit = {}) =>
    handler(new URL(typeof input === "string" ? input : input instanceof URL ? input : input.url), init)) as typeof fetch;
  return () => {
    globalThis.fetch = original;
  };
}

export const jwt = (claims: Record<string, unknown>) =>
  `${Buffer.from('{"alg":"RS256"}').toString("base64url")}.${Buffer.from(JSON.stringify(claims)).toString("base64url")}.sig`;
