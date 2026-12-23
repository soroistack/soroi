import type { Actor } from "~/platform/actor";
import { isAdminRole } from "~/features/members/roles";
import { resolveTimeZone } from "~/features/people/server/service";
import { timeZoneFromCookie } from "~/features/people/time-zone-cookie";
import { TIMER_SCOPE } from "~/features/timer-api/timer-scope";
import { auth } from "~/platform/auth";
import { db } from "~/platform/db";
import { env } from "~/platform/env";

export const json = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: { "cache-control": "no-store" } });

// A cookie POST must come from Time itself or from a browser extension. A web page cannot send a
// chrome-extension:// origin, so other sites cannot start or stop a timer with the person's cookie.
function trustedOrigin(request: Request) {
  const origin = request.headers.get("origin");
  if (!origin) return false;
  return (
    origin === new URL(env.BASE_URL).origin ||
    origin.startsWith("chrome-extension://")
  );
}

// The desktop and phone apps send a `tm_` token with the "time" scope. The extension sends the session cookie.
// The phone sends its time zone in `X-Time-Zone`, the browser in the `soroi_tz` cookie.
export async function actorOf(request: Request): Promise<Actor | Response> {
  const scoped = auth.withRequest(request);
  const session = await scoped.session();
  if (!session) return json({ error: "Sign in to Soroi Time." }, 401);
  if (session.session.method === "token") {
    if (!session.scopes?.includes(TIMER_SCOPE)) {
      return json({ error: "This token cannot use the timer." }, 403);
    }
  } else if (request.method !== "GET" && !trustedOrigin(request)) {
    return json({ error: "Not allowed from this origin." }, 403);
  }
  const current = await scoped.workspaces.current();
  if (!current) return json({ error: "Pick a workspace first." }, 403);
  return {
    userId: session.user.id,
    workspaceId: current.workspace.id,
    isAdmin: isAdminRole(current.role),
    timeZone: await resolveTimeZone(
      db,
      session.user.id,
      timeZoneFromCookie(request.headers.get("cookie")) ??
        request.headers.get("x-time-zone"),
    ),
  };
}
