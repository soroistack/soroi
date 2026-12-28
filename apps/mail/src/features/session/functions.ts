import { readPinnedApps, viewerColor } from "@soroi/suite";
// Server functions. Pages import them. In the browser, the TanStack Start compiler turns each body into an RPC call.
import { createServerFn } from "@tanstack/react-start";
import { getRequestHeaders } from "@tanstack/react-start/server";
import { timeZoneFromCookie } from "~/features/clock/time-zone-cookie";
import { auth } from "~/platform/auth";
import { pool } from "~/platform/db";

function validTimeZone(zone: string | null) {
  if (!zone) return "UTC";
  try {
    new Intl.DateTimeFormat("en", { timeZone: zone });
    return zone;
  } catch {
    return "UTC";
  }
}

// The guard of every signed-in page. Null means signed out.
export const getSession = createServerFn().handler(async () => {
  const user = await auth.user();
  if (!user) return null;
  const current = await auth.workspaces.current();
  const [color, pinnedApps] = await Promise.all([
    viewerColor(auth.workspaces, current?.workspace.id, user.id),
    readPinnedApps(pool, user.id),
  ]);
  return {
    user: {
      id: user.id,
      email: user.email,
      name: user.name,
      color,
      pinnedApps,
    },
    // Server and browser format times in this zone, so the first page matches after hydration.
    timeZone: validTimeZone(
      timeZoneFromCookie(getRequestHeaders().get("cookie")),
    ),
  };
});

export type SessionData = NonNullable<Awaited<ReturnType<typeof getSession>>>;

export const signOut = createServerFn({ method: "POST" }).handler(() =>
  auth.signOut(),
);
