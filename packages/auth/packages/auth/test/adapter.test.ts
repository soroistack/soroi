import { describe, expect, test } from "bun:test";
import { CORE, type CookieOptions, type FrameworkAdapter, bunSql, createAuth, password } from "../src/index.js";
import { signInAs } from "../src/testing.js";
import { DATABASE_URL } from "./helpers.js";

class Redirect extends Error {
  constructor(public to: string) {
    super(`redirect ${to}`);
  }
}

/** Behaves like the Next.js adapter: async request, async cookie writes, one Request per incoming request. */
function fakeAdapter() {
  let current: Request = new Request("https://app.example.test/");
  const written: { name: string; value: string; options: CookieOptions }[] = [];
  const adapter: FrameworkAdapter = {
    getRequest: async () => current,
    setCookie: async (name, value, options) => {
      await new Promise((resolve) => setTimeout(resolve, 5));
      written.push({ name, value, options });
    },
    redirect: (to) => {
      throw new Redirect(to);
    },
  };
  return {
    adapter,
    written,
    use(request: Request) {
      current = request;
    },
  };
}

const schema = `t_adapter_${Date.now()}`;
const sql = new Bun.SQL(DATABASE_URL);

describe("framework adapters", async () => {
  const fake = fakeAdapter();
  const auth = createAuth({
    url: "https://app.example.test",
    secret: "x".repeat(40),
    db: bunSql(sql),
    schema,
    methods: [password({ verifyEmail: false })],
    framework: fake.adapter,
  });
  await auth.users.create({ email: "a@example.com", password: "long enough pw" });

  test("async cookie writes finish before the call returns, and the same request sees the new session", async () => {
    fake.use(new Request("https://app.example.test/", { method: "POST", headers: { origin: "https://app.example.test" } }));
    const result = await auth.password.signIn({ email: "a@example.com", password: "long enough pw" });
    expect(result.ok).toBe(true);
    expect(fake.written.map((c) => c.name)).toContain("__Host-auth_session");
    expect((await auth.user())?.email).toBe("a@example.com");
  });

  test("requireUser redirects with the given next, or the page from a server action's Referer", async () => {
    fake.use(new Request("https://app.example.test/"));
    await expect(auth.requireUser({ next: "/app/deals" })).rejects.toMatchObject({
      to: "https://app.example.test/login?next=%2Fapp%2Fdeals",
    });
    await expect(auth.requireUser({ next: "https://evil.example/" })).rejects.toMatchObject({ to: "https://app.example.test/login" });
    fake.use(new Request("https://app.example.test/", { method: "POST", headers: { "next-action": "abc", referer: "https://app.example.test/settings" } }));
    await expect(auth.requireUser()).rejects.toMatchObject({ to: "https://app.example.test/login?next=%2Fsettings" });
  });

  test("changes over GET are refused through the adapter too", async () => {
    fake.use(new Request("https://app.example.test/"));
    expect(await auth.password.signIn({ email: "a@example.com", password: "long enough pw" })).toEqual({ ok: false, error: "forbidden_origin" });
  });

  test("cleanup", async () => {
    await sql.unsafe(`drop schema if exists "${schema}" cascade`);
  });
});

describe("adapters that cannot set cookies here", async () => {
  const schema2 = `t_adapter_ro_${Date.now()}`;
  let canWrite = true;
  let current = new Request("https://app.example.test/");
  const auth = createAuth({
    url: "https://app.example.test",
    secret: "x".repeat(40),
    db: bunSql(sql),
    schema: schema2,
    methods: [password({ verifyEmail: false })],
    framework: {
      getRequest: async () => current,
      setCookie: async () => canWrite,
      redirect: (to) => {
        throw new Redirect(to);
      },
    },
  });

  test("a session refresh during a read-only render leaves the database expiry as it was", async () => {
    const { cookie, user } = await signInAs(auth, "ro@example.com");
    const core = auth[CORE];
    await core.db.query(`update ${core.s}.sessions set expires_at = now() + interval '1 day' where user_id = $1::uuid`, [user.id]);
    const days = async () =>
      (await core.db.query<{ d: number }>(`select extract(day from expires_at - now())::int as d from ${core.s}.sessions where user_id = $1::uuid`, [user.id]))[0]!.d;

    canWrite = false;
    current = new Request("https://app.example.test/", { headers: { cookie } });
    expect((await auth.user())?.email).toBe("ro@example.com");
    expect(await days()).toBeLessThanOrEqual(1);

    canWrite = true;
    current = new Request("https://app.example.test/", { headers: { cookie } });
    expect((await auth.user())?.email).toBe("ro@example.com");
    expect(await days()).toBeGreaterThanOrEqual(364);
    await sql.unsafe(`drop schema if exists "${schema2}" cascade`);
  });
});
