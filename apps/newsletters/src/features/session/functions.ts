import {
  markAppOpened,
  readFirstOpen,
  readPinnedApps,
  viewerColor,
} from "@soroi/suite";
import { createServerFn } from "@tanstack/react-start";
import { getRequestHeaders } from "@tanstack/react-start/server";
import { timeZoneFromCookie } from "~/features/clock/time-zone-cookie";
import { isAdminRole } from "~/features/members/roles";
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
export const getSession = createServerFn().handler(async () => {
  const user = await auth.user();
  if (!user) return null;
  const [current, workspaces] = await Promise.all([
    auth.workspaces.current(),
    auth.workspaces.list(),
  ]);
  const [color, pinnedApps, firstOpen] = await Promise.all([
    viewerColor(auth.workspaces, current?.workspace.id, user.id),
    readPinnedApps(pool, user.id),
    readFirstOpen(pool, user.id, "newsletters"),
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
    timeZone: validTimeZone(
      timeZoneFromCookie(getRequestHeaders().get("cookie")),
    ),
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
    if (user) await markAppOpened(pool, user.id, "newsletters");
  },
);

export const switchWorkspace = createServerFn({ method: "POST" })
  .validator((data: { workspaceId: string }) => data)
  .handler(({ data }) => auth.workspaces.switch(data));
export function openWorkspace(workspaceId: string) {
  return switchWorkspace({ data: { workspaceId } });
}
