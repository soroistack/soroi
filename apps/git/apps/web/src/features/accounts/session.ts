import type { SuiteLinks } from "~/features/accounts/suite-links";
import { siteUrl } from "@soroi/suite/urls";
import { redirect } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { getRequestHeaders } from "@tanstack/react-start/server";
import { z } from "zod/v4";
import { loginProviders } from "~/features/accounts/server/oidc";
import {
  countUsers,
  sessionFromHeaders,
  signupAllowed,
  viewerFromHeaders,
} from "~/features/accounts/server/service";
import {
  accountUrl,
  markGitOpened,
  soroi,
  soroiFirstOpen,
  soroiPinnedApps,
  soroiWorkspaceIdOf,
} from "~/features/accounts/server/soroi";
import { accountHref, accountLoginHref } from "~/features/accounts/suite-links";
import { listWorkspaces } from "~/features/workspaces/server/service";
import { env, suiteMode } from "~/platform/env";

// Server functions for route beforeLoad. They live outside server/ because route files import them.

const suiteLinks = (): SuiteLinks | null =>
  suiteMode
    ? {
        account: accountUrl(""),
        git: env.PLAINGIT_URL,
        site: siteUrl(env.SOROI_DOMAIN),
      }
    : null;

// What the shell needs on every page: who is logged in, their workspaces and the instance name.
export const getShell = createServerFn({ method: "GET" }).handler(async () => {
  const { viewer, activeWorkspace, recentSignIn } =
    await sessionFromHeaders(getRequestHeaders());
  const [workspaces, pinnedApps, firstOpen] = viewer
    ? await Promise.all([
        listWorkspaces(viewer),
        suiteMode ? soroiPinnedApps(viewer.id) : [],
        suiteMode ? soroiFirstOpen(viewer.id) : false,
      ])
    : [[], [], false];
  return {
    viewer,
    recentSignIn,
    workspaces,
    activeWorkspace,
    pinnedApps,
    firstOpen,
    instanceName: env.PLAINGIT_NAME,
    baseUrl: env.PLAINGIT_URL,
    suite: suiteLinks(),
  };
});

// Sends logged-out visitors to /login and brings them back to `next` afterwards. Suite mode sends
// them to Soroi Account instead, and a person without a workspace to its new workspace page.
export const requireViewer = createServerFn({ method: "GET" })
  .validator(z.object({ next: z.string() }))
  .handler(async ({ data }) => {
    const viewer = await viewerFromHeaders(getRequestHeaders());
    const suite = suiteLinks();
    if (!viewer) {
      if (suite) throw redirect({ href: accountLoginHref(suite, data.next) });
      throw redirect({ to: "/login", search: { next: data.next } });
    }
    if (suite && (await listWorkspaces(viewer)).length === 0)
      throw redirect({ href: accountHref(suite, "/welcome") });
    return { viewer };
  });

// Sign-up and login settings, for the landing, login and sign-up pages.
export const getSignupState = createServerFn({ method: "GET" }).handler(
  async () => {
    const users = suiteMode ? 1 : await countUsers();
    return {
      firstUser: users === 0,
      allowed: await signupAllowed(),
      providers: loginProviders.map((p) => ({ id: p.id, name: p.name })),
    };
  },
);

export const finishIntro = createServerFn({ method: "POST" }).handler(
  async () => {
    const viewer = await viewerFromHeaders(getRequestHeaders());
    if (viewer) await markGitOpened(viewer.id);
  },
);

// Suite mode: makes a workspace picked in Git the active one in Soroi Account too, so the other
// suite apps open it next.
export const activateWorkspace = createServerFn({ method: "POST" })
  .validator(z.object({ slug: z.string() }))
  .handler(async ({ data }) => {
    if (!suiteMode) return { ok: true };
    const workspaceId = await soroiWorkspaceIdOf(data.slug);
    if (workspaceId) await soroi().auth.workspaces.switch({ workspaceId });
    return { ok: true };
  });
