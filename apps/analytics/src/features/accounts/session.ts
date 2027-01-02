import { readFirstOpen, readPinnedApps } from "@soroi/suite";
import { redirect } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { getRequestHeaders } from "@tanstack/react-start/server";
import { z } from "zod/v4";
import { accountLoginUrl, accountUrl } from "~/features/accounts/account-links";
import { identityPool } from "~/features/accounts/server/auth";
import {
  colorFromHeaders,
  viewerFromHeaders,
  workspacesFromHeaders,
} from "~/features/accounts/server/service";
import { env } from "~/platform/env";

// Server functions for route beforeLoad. They live outside server/ because route files import them.

export const getShell = createServerFn({ method: "GET" }).handler(async () => {
  const headers = getRequestHeaders();
  const viewer = await viewerFromHeaders(headers);
  if (!viewer) return { viewer, workspaces: [], baseUrl: env.BASE_URL };
  const [workspaces, color, pinnedApps, firstOpen] = await Promise.all([
    workspacesFromHeaders(headers),
    colorFromHeaders(headers, viewer),
    readPinnedApps(identityPool, viewer.id),
    readFirstOpen(identityPool, viewer.id, "analytics"),
  ]);
  return {
    viewer: { ...viewer, color, pinnedApps, firstOpen },
    workspaces,
    baseUrl: env.BASE_URL,
  };
});

// The browser asks for this once per visit. The server render puts it in the query cache, so a
// click to another page waits for no request. Signing in and switching workspaces reload the page.
export const shellQuery = {
  queryKey: ["shell"],
  queryFn: () => getShell(),
  staleTime: Infinity,
  gcTime: Infinity,
};

export const requireViewer = createServerFn({ method: "GET" })
  .validator(z.object({ next: z.string() }))
  .handler(async ({ data }) => {
    const viewer = await viewerFromHeaders(getRequestHeaders());
    if (!viewer) throw redirect({ href: accountLoginUrl(data.next) });
    if (!viewer.workspaceId) throw redirect({ href: accountUrl("/welcome") });
    return { viewer };
  });
