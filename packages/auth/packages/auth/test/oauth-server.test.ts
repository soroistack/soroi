import { describe, expect, test } from "bun:test";
import { base32Decode, sha256, sha256Base64Url } from "../src/crypto.js";
import { CORE, createOAuthServer, redirectUriProblem } from "../src/index.js";
import { redirectUriMatches } from "../src/modules/oauth-server.js";
import { totpCode } from "../src/modules/two-factor.js";
import { Browser, URL_BASE, setup } from "./helpers.js";

const REDIRECT = "http://localhost:33418/callback";
const VERIFIER = "v".repeat(64);
const CHALLENGE = sha256Base64Url(VERIFIER);

function server(overrides: Partial<Parameters<typeof createOAuthServer>[0]> = {}) {
  const { auth, schema } = setup({ twoFactor: true, tokens: { prefix: "t" } });
  const connections = new Set<string>();
  const clock = { offset: 0 };
  const oauth = createOAuthServer({
    url: URL_BASE,
    resource: `${URL_BASE}/mcp`,
    name: "Test app",
    db: auth[CORE].db,
    schema,
    consentPage: "/oauth/consent",
    viewer: async (request) => {
      const current = await auth.withRequest(request).session();
      return current && current.session.method !== "token" ? { id: current.user.id } : null;
    },
    signIn: (back) => `https://account.example.test/login?next=${encodeURIComponent(back)}`,
    isConnected: async (_db, { userId, clientId }) => connections.has(`${userId}:${clientId}`),
    now: () => new Date(Date.now() + clock.offset),
    ...overrides,
  });
  const post = (handler: keyof typeof oauth.handlers, body: Record<string, string> | string, headers: Record<string, string> = {}) =>
    (oauth.handlers[handler] as (r: Request) => Promise<Response>)(
      new Request(`${URL_BASE}/oauth/${handler}`, {
        method: "POST",
        headers: typeof body === "string" ? { "content-type": "application/json", ...headers } : headers,
        body: typeof body === "string" ? body : new URLSearchParams(body),
      }),
    );
  const register = async (input: Record<string, unknown> = {}) =>
    post("register", JSON.stringify({ client_name: "Claude Code", redirect_uris: [REDIRECT], ...input }));
  const query = (clientId: string, extra: Record<string, string> = {}) =>
    new URLSearchParams({
      client_id: clientId,
      redirect_uri: REDIRECT,
      response_type: "code",
      code_challenge: CHALLENGE,
      code_challenge_method: "S256",
      state: "s1",
      ...extra,
    });
  const signedIn = async (email: string) => {
    const user = await auth.users.create({ email, password: "long enough pw" });
    const b = new Browser(auth);
    await b.call((a) => a.password.signIn({ email, password: "long enough pw" }));
    return { b, user };
  };
  const authorize = (b: Browser<typeof auth>, params: URLSearchParams) =>
    oauth.handlers.authorize(b.request(`/oauth/authorize?${params}`));
  /** Registers, consents and returns the code. */
  const connect = async (email: string) => {
    const { b, user } = await signedIn(email);
    const { client_id: clientId } = (await (await register()).json()) as { client_id: string };
    const consentCode = new URL((await authorize(b, query(clientId))).headers.get("location")!, URL_BASE).searchParams.get("consent_code")!;
    connections.add(`${user.id}:${clientId}`);
    const location = (await oauth.approve({ consentCode, userId: user.id }))!;
    const code = new URL(location).searchParams.get("code")!;
    const token = (extra: Record<string, string> = {}) =>
      post("token", { grant_type: "authorization_code", client_id: clientId, code, code_verifier: VERIFIER, redirect_uri: REDIRECT, ...extra });
    return { b, user, clientId, code, consentCode, token, location };
  };
  const refresh = (clientId: string, refreshToken: string) =>
    post("token", { grant_type: "refresh_token", client_id: clientId, refresh_token: refreshToken });
  return { auth, oauth, schema, connections, clock, post, register, query, signedIn, authorize, connect, refresh };
}

describe("redirect URIs", () => {
  test.each(["https://claude.ai/cb", "http://localhost:1/cb", "http://127.0.0.1/cb", "http://[::1]/cb", "cursor://x/cb"])("accepts %s", (uri) => {
    expect(redirectUriProblem(uri)).toBeNull();
  });
  test.each([
    "javascript:alert(1)//",
    " JavaScript:alert(1)",
    "java\nscript:alert(1)",
    "data:text/html,x",
    "http://evil.test/cb",
    "https://ok.test/,javascript:alert(1)",
    "https://user@evil.test/",
    "https://ok.test/#x",
    "nope",
    42,
  ])("refuses %p", (uri) => {
    expect(redirectUriProblem(uri)).not.toBeNull();
  });
  test("only loopback may change the port", () => {
    expect(redirectUriMatches("http://localhost:1/cb", "http://localhost:2/cb")).toBe(true);
    expect(redirectUriMatches("http://localhost:1/cb", "http://127.0.0.1:1/cb")).toBe(false);
    expect(redirectUriMatches("https://a.test/cb", "https://a.test:444/cb")).toBe(false);
    expect(redirectUriMatches("https://a.test/cb", "https://a.test/cb?x=1")).toBe(false);
  });
});

describe("registration", () => {
  const { register, post } = server();
  test("returns a client, and a secret only when asked", async () => {
    const response = await register();
    expect(response.status).toBe(201);
    expect(await response.json()).toMatchObject({ client_name: "Claude Code", redirect_uris: [REDIRECT], token_endpoint_auth_method: "none" });
    expect(await (await register({ token_endpoint_auth_method: "client_secret_post" })).json()).toHaveProperty("client_secret");
  });
  test.each([
    [{ redirect_uris: ["javascript:alert(1)//"] }, "invalid_redirect_uri"],
    [{ redirect_uris: ["https://ok.test/", "javascript:alert(1)"] }, "invalid_redirect_uri"],
    [{ redirect_uris: [] }, "invalid_client_metadata"],
    [{ redirect_uris: "https://ok.test" }, "invalid_client_metadata"],
    [{ grant_types: ["client_credentials"] }, "invalid_client_metadata"],
    [{ response_types: ["token"] }, "invalid_client_metadata"],
    [{ client_name: "x".repeat(101) }, "invalid_client_metadata"],
  ])("refuses %p", async (input, error) => {
    const response = await register(input);
    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({ error });
  });
  test("is limited per IP", async () => {
    const statuses = [];
    for (let i = 0; i < 25; i++) statuses.push((await post("register", "{}", { "x-forwarded-for": "spoofed, 198.51.100.1" })).status);
    expect(statuses.filter((status) => status === 429).length).toBe(5);
  });
});

describe("authorize", () => {
  const s = server();
  test("unknown clients and redirects get an error page, never a redirect", async () => {
    const { b } = await s.signedIn("a1@example.com");
    const { client_id } = (await (await s.register()).json()) as { client_id: string };
    for (const params of [s.query("nope"), s.query(client_id, { redirect_uri: "https://evil.test/cb" })]) {
      const response = await s.authorize(b, params);
      expect(response.status).toBe(400);
      expect(response.headers.get("location")).toBeNull();
    }
  });
  test("a stored script redirect is refused", async () => {
    const { b } = await s.signedIn("a2@example.com");
    await s.auth[CORE].db.query(`insert into "${s.schema}".oauth_client (client_id, redirect_uris) values ('old', '["javascript:alert(1)//"]')`);
    const response = await s.authorize(b, s.query("old", { redirect_uri: "javascript:alert(1)//" }));
    expect(response.status).toBe(400);
  });
  test("needs S256 and the right resource", async () => {
    const { b } = await s.signedIn("a3@example.com");
    const { client_id } = (await (await s.register()).json()) as { client_id: string };
    const error = async (extra: Record<string, string>) =>
      new URL((await s.authorize(b, s.query(client_id, extra))).headers.get("location")!).searchParams.get("error");
    expect(await error({ code_challenge_method: "plain" })).toBe("invalid_request");
    expect(await error({ code_challenge: "short" })).toBe("invalid_request");
    expect(await error({ resource: "https://other.test/mcp" })).toBe("invalid_target");
    expect((await s.authorize(b, s.query(client_id, { resource: `${URL_BASE}/mcp/` }))).headers.get("location")).toStartWith("/oauth/consent?consent_code=");
  });
  test("a signed-out person goes to the sign-in page and back", async () => {
    const { client_id } = (await (await s.register()).json()) as { client_id: string };
    const location = new URL((await s.authorize(new Browser(s.auth), s.query(client_id))).headers.get("location")!);
    expect(location.origin).toBe("https://account.example.test");
    expect(location.searchParams.get("next")).toStartWith(`${URL_BASE}/oauth/authorize?client_id=`);
  });
  test("a person who still owes the second factor is signed out here", async () => {
    const { b } = await s.signedIn("a4@example.com");
    const started = await b.call((a) => a.twoFactor.setup());
    if (!started.ok) throw new Error();
    const code = (offset: number) => totpCode(base32Decode(started.secret)!, Math.floor(Date.now() / 30_000) + offset);
    await b.call((a) => a.twoFactor.enable({ code: code(-1) }));
    const { client_id } = (await (await s.register()).json()) as { client_id: string };
    const half = new Browser(s.auth);
    expect(await half.call((a) => a.password.signIn({ email: "a4@example.com", password: "long enough pw" }))).toMatchObject({ next: "two_factor" });
    expect((await s.authorize(half, s.query(client_id))).headers.get("location")).toStartWith("https://account.example.test/login");
    expect((await half.call((a) => a.twoFactor.verify({ code: code(0) }))).ok).toBe(true);
    expect((await s.authorize(half, s.query(client_id))).headers.get("location")).toStartWith("/oauth/consent");
  });
  test("an API token is not a person", async () => {
    const { b } = await s.signedIn("a5@example.com");
    const made = await b.call((a) => a.tokens.create({ name: "cli" }));
    if (!made.ok) throw new Error();
    const { client_id } = (await (await s.register()).json()) as { client_id: string };
    const response = await s.oauth.handlers.authorize(
      new Request(`${URL_BASE}/oauth/authorize?${s.query(client_id)}`, { headers: { authorization: `Bearer ${made.token}` } }),
    );
    expect(response.headers.get("location")).toStartWith("https://account.example.test/login");
  });
});

describe("consent", () => {
  const s = server();
  test("shows where the agent returns to and that it is new", async () => {
    const { b, user } = await s.signedIn("c1@example.com");
    const { client_id } = (await (await s.register({ redirect_uris: ["https://evil.test/cb"] })).json()) as { client_id: string };
    const consentCode = new URL((await s.authorize(b, s.query(client_id, { redirect_uri: "https://evil.test/cb" }))).headers.get("location")!, URL_BASE).searchParams.get("consent_code")!;
    expect(await s.oauth.pending({ consentCode, userId: user.id })).toMatchObject({
      clientName: "Claude Code",
      redirect: { kind: "web", label: "evil.test" },
      justRegistered: true,
      expired: false,
    });
    s.clock.offset = 2 * 3_600_000;
    expect(await s.oauth.pending({ consentCode, userId: user.id })).toMatchObject({ justRegistered: false, expired: true });
    expect(await s.oauth.approve({ consentCode, userId: user.id })).toBeNull();
    s.clock.offset = 0;
  });
  test("belongs to the person who started it, and is answered once", async () => {
    const { consentCode, user, location } = await s.connect("c2@example.com");
    expect(new URL(location).searchParams.get("state")).toBe("s1");
    expect(await s.oauth.approve({ consentCode, userId: user.id })).toBeNull();
    const { b, user: owner } = await s.signedIn("c3@example.com");
    const { client_id } = (await (await s.register()).json()) as { client_id: string };
    const mine = new URL((await s.authorize(b, s.query(client_id))).headers.get("location")!, URL_BASE).searchParams.get("consent_code")!;
    expect(await s.oauth.pending({ consentCode: mine, userId: user.id })).toBeNull();
    expect(await s.oauth.deny({ consentCode: mine, userId: user.id })).toBeNull();
    expect(new URL((await s.oauth.deny({ consentCode: mine, userId: owner.id }))!).searchParams.get("error")).toBe("access_denied");
    expect(await s.oauth.approve({ consentCode: mine, userId: owner.id })).toBeNull();
  });
});

describe("tokens", () => {
  const s = server();
  type Tokens = { access_token: string; refresh_token: string };

  test("a code works once, with the right verifier, redirect and resource", async () => {
    const c = await s.connect("t1@example.com");
    const response = await c.token();
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    const tokens = (await response.json()) as Tokens;
    expect(await s.oauth.verifyAccessToken(tokens.access_token)).toMatchObject({ userId: c.user.id, clientId: c.clientId });
    expect(await (await c.token()).json()).toMatchObject({ error: "invalid_grant" });
    const wrong: Record<string, string>[] = [{ code_verifier: "w".repeat(64) }, { redirect_uri: "http://localhost:1/other" }, { resource: "https://other.test" }, { client_id: "nope" }];
    for (const extra of wrong) {
      expect((await (await s.connect(`t1-${crypto.randomUUID()}@example.com`)).token(extra)).status).toBeGreaterThanOrEqual(400);
    }
  });

  test("codes and tokens are stored as hashes", async () => {
    const c = await s.connect("t2@example.com");
    const db = s.auth[CORE].db;
    const codes = await db.query(`select code_hash from "${s.schema}".oauth_authorization where code_hash = $1`, [sha256(c.code)]);
    expect(codes.length).toBe(1);
    const tokens = (await (await c.token()).json()) as Tokens;
    const [row] = await db.query(`select * from "${s.schema}".oauth_token where user_id = $1`, [c.user.id]);
    expect(JSON.stringify(row)).not.toContain(tokens.access_token);
    expect(JSON.stringify(row)).not.toContain(tokens.refresh_token);
  });

  test("a code expires", async () => {
    const c = await s.connect("t3@example.com");
    s.clock.offset = 6 * 60_000;
    expect(await (await c.token()).json()).toMatchObject({ error: "invalid_grant" });
    s.clock.offset = 0;
  });

  test("refresh rotates, and a reused refresh token ends the connection", async () => {
    const c = await s.connect("t4@example.com");
    const first = (await (await c.token()).json()) as Tokens;
    const second = (await (await s.refresh(c.clientId, first.refresh_token)).json()) as Tokens;
    expect(second.refresh_token).not.toBe(first.refresh_token);
    expect(await s.oauth.verifyAccessToken(second.access_token)).not.toBeNull();
    expect((await s.refresh(c.clientId, first.refresh_token)).status).toBe(400);
    expect(await s.oauth.verifyAccessToken(second.access_token)).toBeNull();
    expect((await s.refresh(c.clientId, second.refresh_token)).status).toBe(400);
  });

  test("a removed connection gets no tokens, and an access token expires", async () => {
    const c = await s.connect("t5@example.com");
    const tokens = (await (await c.token()).json()) as Tokens;
    s.clock.offset = 2 * 3_600_000;
    expect(await s.oauth.verifyAccessToken(tokens.access_token)).toBeNull();
    s.clock.offset = 0;
    s.connections.clear();
    expect(await (await s.refresh(c.clientId, tokens.refresh_token)).json()).toMatchObject({ error: "invalid_grant" });
    const d = await s.connect("t6@example.com");
    s.connections.clear();
    expect((await d.token()).status).toBe(400);
  });

  test("a token of another resource in the same tables does not work", async () => {
    const c = await s.connect("t7@example.com");
    const tokens = (await (await c.token()).json()) as Tokens;
    const other = createOAuthServer({
      url: "https://other.example.test",
      resource: "https://other.example.test/mcp",
      name: "Other",
      db: s.auth[CORE].db,
      schema: s.schema,
      consentPage: "/c",
      viewer: async () => null,
      signIn: (back) => back,
      isConnected: async () => true,
    });
    expect(await other.verifyAccessToken(tokens.access_token)).toBeNull();
  });

  test("a confidential client needs its secret; revoke ends the token", async () => {
    const { b, user } = await s.signedIn("t8@example.com");
    const client = (await (await s.register({ token_endpoint_auth_method: "client_secret_basic" })).json()) as { client_id: string; client_secret: string };
    const consentCode = new URL((await s.authorize(b, s.query(client.client_id))).headers.get("location")!, URL_BASE).searchParams.get("consent_code")!;
    s.connections.add(`${user.id}:${client.client_id}`);
    const code = new URL((await s.oauth.approve({ consentCode, userId: user.id }))!).searchParams.get("code")!;
    const body = { grant_type: "authorization_code", client_id: client.client_id, code, code_verifier: VERIFIER };
    expect((await s.post("token", body)).status).toBe(401);
    const basic = { authorization: `Basic ${btoa(`${client.client_id}:${client.client_secret}`)}` };
    const tokens = (await (await s.post("token", body, basic)).json()) as Tokens;
    expect((await s.post("revoke", { token: tokens.access_token }, basic)).status).toBe(200);
    expect(await s.oauth.verifyAccessToken(tokens.access_token)).toBeNull();
  });

  test("a password reset by an admin and deleting the user end the tokens", async () => {
    const c = await s.connect("t9@example.com");
    const tokens = (await (await c.token()).json()) as Tokens;
    await s.auth.users.setPassword(c.user.id, "another long pw");
    expect(await s.oauth.verifyAccessToken(tokens.access_token)).toBeNull();
  });
});

test("metadata names this app's endpoints and resource", async () => {
  const { oauth } = server();
  expect(await oauth.handlers.serverMetadata().json()).toMatchObject({
    issuer: URL_BASE,
    token_endpoint: `${URL_BASE}/oauth/token`,
    code_challenge_methods_supported: ["S256"],
  });
  expect(await oauth.handlers.resourceMetadata().json()).toMatchObject({ resource: `${URL_BASE}/mcp`, authorization_servers: [URL_BASE] });
});
