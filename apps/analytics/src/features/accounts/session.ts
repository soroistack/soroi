import { redirect } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { getRequestHeaders } from "@tanstack/react-start/server";
import { z } from "zod/v4";
import { accountLoginUrl, accountUrl } from "~/features/accounts/account-links";
import { viewerFromHeaders } from "~/features/accounts/server/service";
import { env } from "~/platform/env";

// Server functions for route beforeLoad. They live outside server/ because route files import them.

export const getShell = createServerFn({ method: "GET" }).handler(async () => {
  const viewer = await viewerFromHeaders(getRequestHeaders());
  return { viewer, baseUrl: env.GLANCE_URL };
});

export const requireViewer = createServerFn({ method: "GET" })
  .validator(z.object({ next: z.string() }))
  .handler(async ({ data }) => {
    const viewer = await viewerFromHeaders(getRequestHeaders());
    if (!viewer) throw redirect({ href: accountLoginUrl(data.next) });
    if (!viewer.workspaceId) throw redirect({ href: accountUrl("/welcome") });
    return { viewer };
  });
