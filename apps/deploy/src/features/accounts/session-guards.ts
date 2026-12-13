import type { QueryClient } from "@tanstack/react-query";
import { redirect } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { getRequestHeaders } from "@tanstack/react-start/server";
import { z } from "zod/v4";
import { accountLoginUrl, accountUrl } from "~/features/accounts/accounts";
import {
  colorFromHeaders,
  soroiAuth,
  viewerFromHeaders,
} from "~/features/accounts/server/auth";
import { getIdentityWorkspace } from "~/features/accounts/server/service";
import {
  listSoroiWorkspaces,
  workspaceAccess,
} from "~/features/workspaces/server/service";
import { db } from "~/platform/db";

// Server functions for route beforeLoad. They live outside server/ because route files import them.
// The Start compiler replaces the handlers with RPC calls in the client bundle.

// Sends signed-out visitors to the Soroi Account login and brings them back to `redirect` afterwards.
// A workspace without Deploy goes to /not-enabled, except on pages with `allowNotEnabled`
// (SDK keys). With `allowSignedOut` ("/" and its landing page) a signed-out visitor gets `user: null`.
export const requireUser = createServerFn({ method: "GET" })
  .validator(
    z.object({
      redirect: z.string(),
      allowSignedOut: z.boolean().optional(),
      allowNotEnabled: z.boolean().optional(),
    }),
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
    const notEnabled = !access.ok && access.reason === "not_enabled";
    if (!access.ok && !(notEnabled && data.allowNotEnabled)) {
      if (notEnabled) throw redirect({ to: "/not-enabled" });
      throw redirect({ href: accountUrl("/welcome") });
    }
    const { id, name, email } = viewer.user;
    const color = await colorFromHeaders(
      getRequestHeaders(),
      viewer.session.workspaceId,
      id,
    );
    return { user: { id, name, email, color }, deployEnabled: access.ok };
  });

type SignedIn = Awaited<ReturnType<typeof requireUser>>;

// A signed-in user stays in the query cache for the visit. The server render puts it there, so a
// click to another page waits for no request. A workspace switch reloads the page.
export async function cachedUser(
  queryClient: QueryClient,
  data: {
    redirect: string;
    allowSignedOut?: boolean;
    allowNotEnabled?: boolean;
  },
): Promise<SignedIn> {
  const key = ["signed-in-user"];
  const cached = queryClient.getQueryData<SignedIn>(key);
  if (cached?.user && (cached.deployEnabled || data.allowNotEnabled)) {
    return cached;
  }
  if (cached?.user) throw redirect({ to: "/not-enabled" });
  const signedIn = await requireUser({ data });
  if (signedIn.user) {
    await queryClient.ensureQueryData({
      queryKey: key,
      queryFn: () => signedIn,
      staleTime: Infinity,
      gcTime: Infinity,
    });
  }
  return signedIn;
}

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
    const [workspace, workspaces] = await Promise.all([
      getIdentityWorkspace(workspaceId),
      listSoroiWorkspaces(db, viewer.user.id),
    ]);
    return {
      email: viewer.user.email,
      workspaceId,
      workspaceName: workspace?.name ?? "This workspace",
      workspaces,
    };
  },
);

// Clears the shared cookie, so this signs the person out of every Soroi app.
export const signOut = createServerFn({ method: "POST" }).handler(async () => {
  const auth = await soroiAuth();
  await auth.signOut();
  return { redirectTo: accountUrl("/login") };
});

// Sets the active workspace of the shared session, so every Soroi app follows.
// The auth package accepts this change only over POST.
export const switchWorkspace = createServerFn({ method: "POST" })
  .validator(z.object({ workspaceId: z.string() }))
  .handler(async ({ data }) => {
    const auth = await soroiAuth();
    return auth.workspaces.switch(data);
  });

// The switcher opens the home page afterwards: pages of the old workspace may not exist in the new one.
export function openWorkspace(workspaceId: string) {
  return switchWorkspace({ data: { workspaceId } });
}
