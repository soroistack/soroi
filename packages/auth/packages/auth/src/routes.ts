import { verifyEmailLink } from "./account.js";
import { type Core, type RequestContext, assertSameOrigin, createContext, link, normalizeEmail, safeNext, serializeCookie } from "./core.js";
import { AuthException } from "./errors.js";
import { revokePresented } from "./modules/tokens.js";
import { oauthCallback, startOAuth } from "./oauth/flow.js";
import { createSession, getUser, insertUser, signOut } from "./sessions.js";
import type { OAuthProviderId } from "./types.js";

const redirect = (to: string) => new Response(null, { status: 302, headers: { location: to } });
const notFound = () => new Response("Not found", { status: 404 });

/** Dev login works only outside production and only on local hosts, so a leaked env var cannot open production. */
export function devLoginAllowed(core: Core): boolean {
  if (!core.config.devLogin || process.env.NODE_ENV === "production") return false;
  const host = core.url.hostname;
  return ["localhost", "127.0.0.1", "[::1]"].includes(host) || host.endsWith(".localhost") || host.endsWith(".test");
}

async function devLogin(core: Core, ctx: RequestContext): Promise<Response> {
  if (!devLoginAllowed(core)) return notFound();
  const email = normalizeEmail(core.config.devLogin!);
  const user = (await getUser(core, core.db, "email", email)) ?? (await insertUser(core, { email, verified: true }));
  await createSession(core, ctx, user.id, "dev");
  return redirect(safeNext(core, ctx.url.searchParams.get("next"), core.pages.afterSignIn));
}

async function route(core: Core, ctx: RequestContext): Promise<Response> {
  const path = ctx.url.pathname;
  if (!path.startsWith(`${core.basePath}/`)) return notFound();
  const [first, second, ...rest] = path.slice(core.basePath.length + 1).split("/");
  if (rest.length) return notFound();
  const method = ctx.request.method.toUpperCase();

  if (method === "GET" && (first === "google" || first === "github")) {
    const provider = first as OAuthProviderId;
    if (second === undefined) return startOAuth(core, ctx, provider);
    if (second === "callback") return oauthCallback(core, ctx, provider);
    return notFound();
  }
  if (second !== undefined) return notFound();
  if (method === "GET" && first === "verify") {
    return redirect(await verifyEmailLink(core, ctx, ctx.url.searchParams.get("token") ?? "", ctx.url.searchParams.get("next")));
  }
  if (method === "POST" && first === "sign-out") {
    assertSameOrigin(core, ctx);
    await signOut(core, ctx);
    const wantsJson = ctx.request.headers.get("accept")?.includes("application/json");
    return wantsJson ? new Response(null, { status: 204 }) : new Response(null, { status: 303, headers: { location: core.pages.afterSignOut } });
  }
  if (method === "POST" && first === "revoke" && core.modules.tokens) {
    await revokePresented(core, ctx);
    return new Response(null, { status: 204 });
  }
  if (method === "GET" && first === "dev") return devLogin(core, ctx);
  return notFound();
}

/** Serves `<basePath>/*`: OAuth start and callback, e-mail links, sign-out, token revoke and dev login. */
export async function handle(core: Core, request: Request): Promise<Response> {
  const cookies: string[] = [];
  const ctx = createContext(core, request, (name, value, options) => {
    cookies.push(serializeCookie(name, value, options));
  });
  let response: Response;
  try {
    response = await route(core, ctx);
  } catch (error) {
    if (!(error instanceof AuthException)) throw error;
    response =
      error.code === "forbidden_origin"
        ? new Response("Forbidden", { status: 403 })
        : error.code === "not_signed_in"
          ? new Response("Unauthorized", { status: 401 })
          : redirect(link(core, core.pages.error, { error: error.code }));
  }
  const headers = new Headers(response.headers);
  for (const cookie of cookies) headers.append("set-cookie", cookie);
  headers.set("cache-control", "no-store");
  return new Response(response.body, { status: response.status, headers });
}
