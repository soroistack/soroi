import { markAppOpened, readFirstOpen, readPinnedApps } from "@soroi/suite";
import { redirect } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { getRequestHeaders } from "@tanstack/react-start/server";
import { z } from "zod/v4";
import { projectCounts } from "~/features/projects/server/workspace-counts";
import { accountLoginUrl, accountUrl } from "~/platform/account-links";
import {
  auth,
  colorFromHeaders,
  viewerFromHeaders,
  workspacesFromHeaders,
} from "~/platform/auth";
import { pool } from "~/platform/db";

// Server functions for route beforeLoad. They live outside server/ because route files import them.

// Sends signed-out visitors to the Soroi Account login and brings them back to `redirect` afterwards.
// With `allowSignedOut` ("/" and its landing page) a signed-out visitor gets null.
export const getSignedInUser = createServerFn({ method: "GET" })
  .validator(
    z.object({ redirect: z.string(), allowSignedOut: z.boolean().optional() }),
  )
  .handler(async ({ data }) => {
    const headers = getRequestHeaders();
    const user = await viewerFromHeaders(headers);
    if (!user && data.allowSignedOut) return null;
    if (!user) throw redirect({ href: accountLoginUrl(data.redirect) });
    if (!user.workspaceId) throw redirect({ href: accountUrl("/welcome") });
    const [workspaces, color, pinnedApps, firstOpen] = await Promise.all([
      workspacesFromHeaders(headers),
      colorFromHeaders(headers, user),
      readPinnedApps(pool, user.id),
      readFirstOpen(pool, user.id, "translate"),
    ]);
    const counts = await projectCounts(
      workspaces.map((workspace) => workspace.id),
    );
    return {
      user: { ...user, color, pinnedApps, firstOpen },
      workspaces: workspaces.map((workspace) => ({
        ...workspace,
        itemCount: counts.get(workspace.id) ?? 0,
      })),
    };
  });

export type SignedInUser = NonNullable<
  Awaited<ReturnType<typeof getSignedInUser>>
>;

// A signed-in user stays in the query cache for the visit. The server render puts it there, so a
// click to another page waits for no request. A workspace switch reloads the page.
export const signedInUserKey = ["signed-in-user"];

// The guard of every page but "/".
export async function requireUser({ data }: { data: { redirect: string } }) {
  const signedIn = await getSignedInUser({ data });
  // Without allowSignedOut the server function redirects instead of answering null.
  return signedIn!;
}

// Clears the shared cookie, so this signs the user out of every Soroi app.
export const signOut = createServerFn({ method: "POST" }).handler(async () => {
  await auth.signOut();
  return { ok: true };
});

export const finishIntro = createServerFn({ method: "POST" }).handler(
  async () => {
    const user = await auth.user();
    if (user) await markAppOpened(pool, user.id, "translate");
  },
);

// Sets the active workspace of the shared session, so every Soroi app follows.
// The auth package accepts this change only over POST.
export const switchWorkspace = createServerFn({ method: "POST" })
  .validator(z.object({ workspaceId: z.string() }))
  .handler(({ data }) => auth.workspaces.switch(data));

// The switcher opens the home page afterwards: pages of the old workspace may not exist in the new one.
export function openWorkspace(workspaceId: string) {
  return switchWorkspace({ data: { workspaceId } });
}
