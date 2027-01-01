// Server functions. Pages import them. In the browser, the TanStack Start compiler turns each body into an RPC call.
import {
  markAppOpened,
  readFirstOpen,
  readPinnedApps,
  viewerColor,
} from "@soroi/suite";
import { createServerFn } from "@tanstack/react-start";
import { projectCounts } from "~/features/projects/server/workspace-counts";
import { visibleRotation } from "~/features/rotation/server/visible-rotation";
import { auth } from "~/platform/auth";
import { db, pool } from "~/platform/db";
import { checkDevice } from "~/platform/trpc";

// The guard of every signed-in page. Null means signed out.
export const getSession = createServerFn().handler(async () => {
  const user = await auth.user();
  if (!user || !(await checkDevice(db)).ok) return null;
  const [current, workspaces] = await Promise.all([
    auth.workspaces.current(),
    auth.workspaces.list(),
  ]);
  const [rotation, color, pinnedApps, firstOpen, counts] = await Promise.all([
    current
      ? visibleRotation(db, {
          userId: user.id,
          role: current.role,
          workspaceId: current.workspace.id,
        })
      : [],
    viewerColor(auth.workspaces, current?.workspace.id, user.id),
    readPinnedApps(pool, user.id),
    readFirstOpen(pool, user.id, "secrets"),
    projectCounts(
      user.id,
      workspaces.map((row) => row.workspace.id),
    ),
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
    workspaces: workspaces.map((row) => ({
      ...row.workspace,
      role: row.role,
      itemCount: counts.get(row.workspace.id) ?? 0,
    })),
    rotationCount: rotation.length,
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
    if (user) await markAppOpened(pool, user.id, "secrets");
  },
);

export const switchWorkspace = createServerFn({ method: "POST" })
  .validator((data: { workspaceId: string }) => data)
  .handler(({ data }) => auth.workspaces.switch(data));

// The switcher opens the home page afterwards: pages of the old workspace may not exist in the new one.
export function openWorkspace(workspaceId: string) {
  return switchWorkspace({ data: { workspaceId } });
}
