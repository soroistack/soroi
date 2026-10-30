import { createFileRoute } from "@tanstack/react-router";
import { auth } from "~/features/accounts/server/auth";
import { loadAppDeps } from "~/features/apps/server/app-deps";
import { completeGithubInstall } from "~/features/apps/server/git-connect";
import { defaultCloudDeps } from "~/features/cloud-resources/server/service";
import { db } from "~/platform/db";
import { env } from "~/platform/env";

// The Orbit GitHub App's setup URL. GitHub sends the person here after they install the app.
export const Route = createFileRoute("/api/git/github/setup")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const url = new URL(request.url);
        const session = await auth.api.getSession({ headers: request.headers });
        const back = new URL("/apps", env.BASE_URL);
        if (!session?.user) {
          back.searchParams.set(
            "gitError",
            "Sign in to Orbit, then connect GitHub again.",
          );
          return Response.redirect(back.toString(), 302);
        }
        const result = await completeGithubInstall(
          db,
          {
            installationId: url.searchParams.get("installation_id"),
            state: url.searchParams.get("state"),
            code: url.searchParams.get("code"),
            userId: session.user.id,
            secret: env.AUTH_SECRET,
          },
          await loadAppDeps(defaultCloudDeps),
        );
        if (result.ok) back.searchParams.set("connected", "github");
        else back.searchParams.set("gitError", result.reason);
        return Response.redirect(back.toString(), 302);
      },
    },
  },
});
