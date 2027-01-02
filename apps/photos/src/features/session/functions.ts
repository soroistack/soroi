import {
  markAppOpened,
  readFirstOpen,
  readPinnedApps,
  viewerColor,
} from "@soroi/suite";
// Server functions. Pages import them. In the browser, the TanStack Start compiler turns each body into an RPC call.
import { createServerFn } from "@tanstack/react-start";
import { getCookie } from "@tanstack/react-start/server";
import { isValidTimeZone } from "~/features/media/dates";
import { TIME_ZONE_COOKIE } from "~/features/session/time-zone";
import { auth } from "~/platform/auth";
import { pool } from "~/platform/db";

// The guard of every signed-in page. Null means signed out.
export const getSession = createServerFn().handler(async () => {
  const user = await auth.user();
  if (!user) return null;
  const current = await auth.workspaces.current();
  // UTC until the first page load has set the cookie.
  const zone = getCookie(TIME_ZONE_COOKIE);
  const [color, pinnedApps, firstOpen] = await Promise.all([
    viewerColor(auth.workspaces, current?.workspace.id, user.id),
    readPinnedApps(pool, user.id),
    readFirstOpen(pool, user.id, "photos"),
  ]);
  return {
    user: {
      id: user.id,
      email: user.email,
      name: user.name,
      color,
      pinnedApps,
      firstOpen,
    },
    workspace: current?.workspace ?? null,
    timeZone: zone && isValidTimeZone(zone) ? zone : "UTC",
  };
});

export type SessionData = NonNullable<Awaited<ReturnType<typeof getSession>>>;

// The browser asks for the session once per visit. The server render puts it in the query cache,
// so a click to another page waits for no request. A workspace switch reloads the page.
export const sessionQuery = {
  queryKey: ["session"],
  queryFn: () => getSession(),
  staleTime: Infinity,
  gcTime: Infinity,
};

export const signOut = createServerFn({ method: "POST" }).handler(() =>
  auth.signOut(),
);

export const finishIntro = createServerFn({ method: "POST" }).handler(
  async () => {
    const user = await auth.user();
    if (user) await markAppOpened(pool, user.id, "photos");
  },
);
