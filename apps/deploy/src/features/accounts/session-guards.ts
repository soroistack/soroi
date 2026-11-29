import { redirect } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { getRequestHeaders } from "@tanstack/react-start/server";
import { z } from "zod/v4";
import { accountLoginUrl, accountUrl } from "~/features/accounts/accounts";
import { soroiAuth, viewerFromHeaders } from "~/features/accounts/server/auth";
import { getIdentityWorkspace } from "~/features/accounts/server/service";
import { workspaceAccess } from "~/features/workspaces/server/service";
import { db } from "~/platform/db";

// Server functions for route beforeLoad. They live outside server/ because route files import them.
// The Start compiler replaces the handlers with RPC calls in the client bundle.

// Sends signed-out visitors to the Soroi Account login and brings them back to `redirect` afterwards.
// A workspace without Deploy goes to /not-enabled. With `allowSignedOut` ("/" and its landing page)
// a signed-out visitor gets `user: null`.
export const requireUser = createServerFn({ method: "GET" })
  .validator(
    z.object({ redirect: z.string(), allowSignedOut: z.boolean().optional() }),
  )
  .handler(async ({ data }) => {
    const viewer = await viewerFromHeaders(getRequestHeaders());
    if (!viewer) {
      if (data.allowSignedOut) return { user: null };
      throw redirect({ href: accountLoginUrl(data.redirect) });
    }
    const access = await workspaceAccess(
      db,
      viewer.user.id,
      viewer.session.workspaceId,
    );
    if (!access.ok) {
      if (access.reason === "not_enabled")
        throw redirect({ to: "/not-enabled" });
      throw redirect({ href: accountUrl("/welcome") });
    }
    const { id, name, email } = viewer.user;
    return { user: { id, name, email } };
  });

// For /not-enabled. Sends the visitor on when Deploy is on for the active workspace after all.
export const getNotEnabledWorkspace = createServerFn({ method: "GET" }).handler(
  async () => {
    const viewer = await viewerFromHeaders(getRequestHeaders());
    if (!viewer) throw redirect({ href: accountLoginUrl("/") });
    const workspaceId = viewer.session.workspaceId;
    const access = await workspaceAccess(db, viewer.user.id, workspaceId);
    if (access.ok) throw redirect({ to: "/" });
    if (access.reason !== "not_enabled" || !workspaceId) {
      throw redirect({ href: accountUrl("/welcome") });
    }
    const workspace = await getIdentityWorkspace(workspaceId);
    return {
      email: viewer.user.email,
      workspaceName: workspace?.name ?? "This workspace",
    };
  },
);

// Clears the shared cookie, so this signs the person out of every Soroi app.
export const signOut = createServerFn({ method: "POST" }).handler(async () => {
  const auth = await soroiAuth();
  await auth.signOut();
  return { redirectTo: accountUrl("/login") };
});
