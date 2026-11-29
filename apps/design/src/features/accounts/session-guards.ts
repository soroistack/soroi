import { redirect } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { getRequestHeaders } from "@tanstack/react-start/server";
import { z } from "zod/v4";
import { accountLoginUrl, accountUrl } from "~/platform/account-links";
import {
  auth,
  viewerFromHeaders,
  workspacesFromHeaders,
} from "~/platform/auth";

// Server functions for route beforeLoad. They live outside server/ because route files import them.

// Sends signed-out visitors to the Soroi Account login and brings them back to `redirect` afterwards.
export const requireUser = createServerFn({ method: "GET" })
  .validator(z.object({ redirect: z.string() }))
  .handler(async ({ data }) => {
    const headers = getRequestHeaders();
    const user = await viewerFromHeaders(headers);
    if (!user) throw redirect({ href: accountLoginUrl(data.redirect) });
    if (!user.workspaceId) throw redirect({ href: accountUrl("/welcome") });
    return { user, workspaces: await workspacesFromHeaders(headers) };
  });

// Clears the shared cookie, so this signs the user out of every Soroi app.
export const signOut = createServerFn({ method: "POST" }).handler(async () => {
  await auth.signOut();
  return { ok: true };
});

// Sets the active workspace of the shared session, so every Soroi app follows.
// The auth package accepts this change only over POST.
export const switchWorkspace = createServerFn({ method: "POST" })
  .validator(z.object({ workspaceId: z.string() }))
  .handler(({ data }) => auth.workspaces.switch(data));

// The switcher opens the home page afterwards: pages of the old workspace may not exist in the new one.
export function openWorkspace(workspaceId: string) {
  return switchWorkspace({ data: { workspaceId } });
}
