import { createFileRoute } from "@tanstack/react-router";
import { auth } from "~/features/accounts/server/auth";
import { GITLAB_REDIRECT_PATH } from "~/features/apps/apps";
import { loadAppDeps } from "~/features/apps/server/app-deps";
import { completeGitlabOauth } from "~/features/apps/server/git-connect";
import { defaultCloudDeps } from "~/features/cloud-resources/server/service";
import { db } from "~/platform/db";
import { env } from "~/platform/env";

// GitLab's OAuth redirect URI. Orbit swaps the code for tokens and keeps the refresh token encrypted.
export const Route = createFileRoute("/api/git/gitlab/callback")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const url = new URL(request.url);
        const session = await auth.api.getSession({ headers: request.headers });
        const back = new URL("/apps", env.BASE_URL);
        if (!session?.user) {
          back.searchParams.set(
            "gitError",
            "Sign in to Orbit, then connect GitLab again.",
          );
          return Response.redirect(back.toString(), 302);
        }
        const result = await completeGitlabOauth(
          db,
          {
            code: url.searchParams.get("code"),
            state: url.searchParams.get("state"),
            userId: session.user.id,
            secret: env.AUTH_SECRET,
            redirectUri: `${env.BASE_URL}${GITLAB_REDIRECT_PATH}`,
          },
          await loadAppDeps(defaultCloudDeps),
        );
        if (result.ok) back.searchParams.set("connected", "gitlab");
        else back.searchParams.set("gitError", result.reason);
        return Response.redirect(back.toString(), 302);
      },
    },
  },
});
