import { type Auth, CORE } from "./index.js";
import { createContext, normalizeEmail } from "./core.js";
import { createSession, getUser, insertUser } from "./sessions.js";
import type { User } from "./types.js";

/**
 * Signs in as a user in tests, without a password or provider. Creates the user when the e-mail is new.
 * Returns a `cookie` header value and a `request()` helper that sends it.
 */
export async function signInAs(auth: Auth<any>, email: string, options: { name?: string; verified?: boolean } = {}) {
  const core = auth[CORE];
  const normalized = normalizeEmail(email);
  const existing = await getUser(core, core.db, "email", normalized);
  const user: User =
    existing ?? (await insertUser(core, { email: normalized, name: options.name ?? null, verified: options.verified ?? true }));
  let token = "";
  const ctx = createContext(core, new Request(core.url), (name, value) => {
    if (name === core.cookies.session) token = value;
  });
  await createSession(core, ctx, user.id, "dev");
  const cookie = `${core.cookies.session}=${encodeURIComponent(token)}`;
  return {
    user,
    cookie,
    /** A Request to the app with the session cookie and a same-origin Origin header. */
    request(path = "/", init: RequestInit = {}) {
      const headers = new Headers(init.headers);
      headers.set("cookie", [headers.get("cookie"), cookie].filter(Boolean).join("; "));
      if (init.method && init.method !== "GET" && !headers.has("origin")) headers.set("origin", core.origin);
      return new Request(new URL(path, core.url), { ...init, headers });
    },
  };
}
