import { describe, expect, test } from "bun:test";
import { createCore, signInLink } from "../src/core.js";
import { AuthConfigError, bunSql, createAuth, password } from "../src/index.js";
import { setup } from "./helpers.js";

const ACCOUNT = "https://account.example.test";
const APP = "https://app.example.test";
const EVIL = "https://evil.example.com";

function signInRequest(origin: string) {
  return new Request(`${origin}/login`, { method: "POST", headers: { origin, "x-forwarded-for": "203.0.113.9" } });
}

describe("shared session cookie", () => {
  test("sets Domain and the __Secure- prefix", async () => {
    const { auth } = setup({ url: ACCOUNT, cookie: { domain: "example.test" } });
    await auth.users.create({ email: "a@example.test", password: "correct horse battery", emailVerified: true });
    const api = auth.withRequest(signInRequest(ACCOUNT));
    const result = await api.password.signIn({ email: "a@example.test", password: "correct horse battery" });
    expect(result.ok).toBe(true);
    const cookie = api.headers.getSetCookie().find((line) => line.includes("_session="))!;
    expect(cookie).toStartWith("__Secure-auth_session=");
    expect(cookie).toContain("Domain=example.test");
  });

  test("a session from the login service signs the user in on another app", async () => {
    const { auth: account, schema, sql } = setup({ url: ACCOUNT, cookie: { domain: "example.test" } });
    const app = createAuth({
      url: APP,
      secret: "another-secret-that-is-at-least-32-characters",
      db: bunSql(sql),
      schema,
      methods: [password()],
      cookie: { domain: "example.test" },
    });
    await account.users.create({ email: "b@example.test", password: "correct horse battery", emailVerified: true });
    const api = account.withRequest(signInRequest(ACCOUNT));
    await api.password.signIn({ email: "b@example.test", password: "correct horse battery" });
    const pair = api.headers.getSetCookie().find((line) => line.includes("_session="))!.split(";")[0]!;

    const user = await app.withRequest(new Request(`${APP}/`, { headers: { cookie: pair } })).user();
    expect(user?.email).toBe("b@example.test");
  });

  test("rejects a cookie domain that does not contain the app's host", () => {
    expect(() => setup({ url: ACCOUNT, cookie: { domain: "other.test" } })).toThrow(AuthConfigError);
  });
});

describe("next on trusted origins", () => {
  test("sign-in may send the user back to a trusted app", async () => {
    const { auth } = setup({ url: ACCOUNT, trustedOrigins: [APP] });
    await auth.users.create({ email: "c@example.test", password: "correct horse battery", emailVerified: true });
    const api = auth.withRequest(signInRequest(ACCOUNT));
    const result = await api.password.signIn({
      email: "c@example.test",
      password: "correct horse battery",
      next: `${APP}/projects?tab=1`,
    });
    expect(result.ok && result.redirectTo).toBe(`${APP}/projects?tab=1`);
  });

  test("other origins and tricks still fall back", async () => {
    const { auth } = setup({ url: ACCOUNT, trustedOrigins: [APP] });
    await auth.users.create({ email: "d@example.test", password: "correct horse battery", emailVerified: true });
    for (const next of [`${EVIL}/x`, `${APP}//evil.example.com/x`, "javascript:alert(1)"]) {
      const api = auth.withRequest(signInRequest(ACCOUNT));
      const result = await api.password.signIn({ email: "d@example.test", password: "correct horse battery", next });
      expect(result.ok && result.redirectTo).toBe("/");
    }
  });

  test("a sign-in page on another origin gets a full next URL", () => {
    const { schema, sql } = setup();
    const core = createCore({
      url: APP,
      secret: "test-secret-that-is-at-least-32-characters-long",
      db: bunSql(sql),
      schema,
      methods: [password()],
      pages: { signIn: `${ACCOUNT}/login` },
    });
    const target = new URL(signInLink(core, { next: "/projects" }));
    expect(target.origin).toBe(ACCOUNT);
    expect(target.searchParams.get("next")).toBe(`${APP}/projects`);
  });
});
