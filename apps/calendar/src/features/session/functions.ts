import { viewerColor } from "@soroi/suite";
// Server functions. Pages import them. In the browser, the TanStack Start compiler turns each body into an RPC call.
import { createServerFn } from "@tanstack/react-start";
import { getCookie } from "@tanstack/react-start/server";
import { TIME_ZONE_COOKIE } from "~/features/session/time-zone";
import { isValidTimeZone } from "~/features/views/days";
import { auth } from "~/platform/auth";

// The guard of every signed-in page. Null means signed out.
export const getSession = createServerFn().handler(async () => {
  const user = await auth.user();
  if (!user) return null;
  const [current, workspaces] = await Promise.all([
    auth.workspaces.current(),
    auth.workspaces.list(),
  ]);
  // UTC until the first page load has set the cookie.
  const zone = getCookie(TIME_ZONE_COOKIE);
  const color = await viewerColor(
    auth.workspaces,
    current?.workspace.id,
    user.id,
  );
  return {
    user: { id: user.id, email: user.email, name: user.name, color },
    workspace: current?.workspace ?? null,
    role: current?.role ?? null,
    workspaces: workspaces.map((row) => ({ ...row.workspace, role: row.role })),
    timeZone: zone && isValidTimeZone(zone) ? zone : "UTC",
  };
});

export type SessionData = NonNullable<Awaited<ReturnType<typeof getSession>>>;

export const signOut = createServerFn({ method: "POST" }).handler(() =>
  auth.signOut(),
);

export const switchWorkspace = createServerFn({ method: "POST" })
  .validator((data: { workspaceId: string }) => data)
  .handler(({ data }) => auth.workspaces.switch(data));

// The switcher opens the home page afterwards: calendars of the old workspace do not exist in the new one.
export function openWorkspace(workspaceId: string) {
  return switchWorkspace({ data: { workspaceId } });
}
