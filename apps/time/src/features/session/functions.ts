import {
  markAppOpened,
  readFirstOpen,
  readPinnedApps,
  viewerColor,
} from "@soroi/suite";
// Server functions. Pages import them. In the browser, the TanStack Start compiler turns each body into an RPC call.
import { createServerFn } from "@tanstack/react-start";
import { getRequestHeaders } from "@tanstack/react-start/server";
import { isAdminRole } from "~/features/members/roles";
import { resolveTimeZone } from "~/features/people/server/service";
import { timeZoneFromCookie } from "~/features/people/time-zone-cookie";
import { projectCounts } from "~/features/projects/server/workspace-counts";
import { auth } from "~/platform/auth";
import { db, pool } from "~/platform/db";

// The guard of every signed-in page. Null means signed out.
export const getSession = createServerFn().handler(async () => {
  const user = await auth.user();
  if (!user) return null;
  const [current, workspaces, timeZone] = await Promise.all([
    auth.workspaces.current(),
    auth.workspaces.list(),
    resolveTimeZone(
      db,
      user.id,
      timeZoneFromCookie(getRequestHeaders().get("cookie")),
    ),
  ]);
  const [color, pinnedApps, firstOpen, counts] = await Promise.all([
    viewerColor(auth.workspaces, current?.workspace.id, user.id),
    readPinnedApps(pool, user.id),
    readFirstOpen(pool, user.id, "time"),
    projectCounts(workspaces.map((row) => row.workspace.id)),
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
    timeZone,
    workspaces: workspaces.map((row) => ({
      ...row.workspace,
      role: row.role,
      itemCount: counts.get(row.workspace.id) ?? 0,
    })),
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
    if (user) await markAppOpened(pool, user.id, "time");
  },
);

export const switchWorkspace = createServerFn({ method: "POST" })
  .validator((data: { workspaceId: string }) => data)
  .handler(({ data }) => auth.workspaces.switch(data));

// The switcher opens the home page afterwards: entries and projects of the old workspace do not exist in the new one.
export function openWorkspace(workspaceId: string) {
  return switchWorkspace({ data: { workspaceId } });
}
