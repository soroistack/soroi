import {
  markAppOpened,
  readFirstOpen,
  readPinnedApps,
  viewerColor,
} from "@soroi/suite";
// Server functions. Pages import them. In the browser, the TanStack Start compiler turns each body into an RPC call.
import { createServerFn } from "@tanstack/react-start";
import { getRequestHeaders } from "@tanstack/react-start/server";
import { timeZoneFromCookie } from "~/features/clock/time-zone-cookie";
import { isAdminRole } from "~/features/members/roles";
import { lastSpace } from "~/features/personal/last-space";
import { auth } from "~/platform/auth";
import { pool } from "~/platform/db";
import { env } from "~/platform/env";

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
  const [current, workspaces] = await Promise.all([
    auth.workspaces.current(),
    auth.workspaces.list(),
  ]);
  const cookies = getRequestHeaders().get("cookie");
  const [color, pinnedApps, firstOpen] = await Promise.all([
    viewerColor(auth.workspaces, current?.workspace.id, user.id),
    readPinnedApps(pool, user.id),
    readFirstOpen(pool, user.id, "chat"),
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
    role: current?.role ?? null,
    isAdmin: isAdminRole(current?.role),
    hasGifs: Boolean(env.KLIPY_API_KEY),
    // Server and browser format times in this zone, so the first page matches after hydration.
    timeZone: validTimeZone(timeZoneFromCookie(cookies)),
    lastSpace: lastSpace(cookies),
    workspaces: workspaces.map((row) => ({ ...row.workspace, role: row.role })),
  };
});

export type SessionData = NonNullable<Awaited<ReturnType<typeof getSession>>>;

export const signOut = createServerFn({ method: "POST" }).handler(() =>
  auth.signOut(),
);

export const finishIntro = createServerFn({ method: "POST" }).handler(
  async () => {
    const user = await auth.user();
    if (user) await markAppOpened(pool, user.id, "chat");
  },
);

export const switchWorkspace = createServerFn({ method: "POST" })
  .validator((data: { workspaceId: string }) => data)
  .handler(({ data }) => auth.workspaces.switch(data));

// The switcher opens the home page afterwards: the channels of the old workspace do not exist in the new one.
export function openWorkspace(workspaceId: string) {
  return switchWorkspace({ data: { workspaceId } });
}
