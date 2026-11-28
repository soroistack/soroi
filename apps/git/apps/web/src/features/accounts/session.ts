import { redirect } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { getRequestHeaders } from "@tanstack/react-start/server";
import { z } from "zod/v4";
import { loginProviders } from "~/features/accounts/server/oidc";
import {
  countUsers,
  signupAllowed,
  viewerFromHeaders,
} from "~/features/accounts/server/service";
import { listWorkspaces } from "~/features/workspaces/server/service";
import { env } from "~/platform/env";

// Server functions for route beforeLoad. They live outside server/ because route files import them.

// What the shell needs on every page: who is logged in, their workspaces and the instance name.
export const getShell = createServerFn({ method: "GET" }).handler(async () => {
  const viewer = await viewerFromHeaders(getRequestHeaders());
  const workspaces = viewer ? await listWorkspaces(viewer) : [];
  return {
    viewer,
    workspaces,
    instanceName: env.PLAINGIT_NAME,
    baseUrl: env.PLAINGIT_URL,
  };
});

// Sends logged-out visitors to /login and brings them back to `next` afterwards.
export const requireViewer = createServerFn({ method: "GET" })
  .validator(z.object({ next: z.string() }))
  .handler(async ({ data }) => {
    const viewer = await viewerFromHeaders(getRequestHeaders());
    if (!viewer) {
      throw redirect({ to: "/login", search: { next: data.next } });
    }
    return { viewer };
  });

// Sign-up and login settings, for the landing, login and sign-up pages.
export const getSignupState = createServerFn({ method: "GET" }).handler(
  async () => {
    const users = await countUsers();
    return {
      firstUser: users === 0,
      allowed: await signupAllowed(),
      providers: loginProviders.map((p) => ({ id: p.id, name: p.name })),
    };
  },
);
