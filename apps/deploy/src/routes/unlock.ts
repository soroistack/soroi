import { randomBytes } from "node:crypto";
import { createFileRoute } from "@tanstack/react-router";
import { accountUrl, safeRedirectPath } from "~/features/accounts/accounts";
import {
  sessionViewer,
  viewerFromHeaders,
} from "~/features/accounts/server/auth";
import {
  isKnownBrowser,
  pathOfTicket,
  unlockedCookies,
  unlockStateCookie,
} from "~/features/accounts/server/browser-lock";
import { recordEvent } from "~/features/audit/server/service";
import { clientIp } from "~/features/databases/server/agent-api";
import { workspaceAccess } from "~/features/workspaces/server/service";
import { db } from "~/platform/db";
import { env } from "~/platform/env";

// Not Response.redirect(): its headers are immutable, and a renewed session cookie must go out too.
function redirectTo(location: string, cookies: string[] = []) {
  const headers = new Headers({ location, "cache-control": "no-store" });
  for (const cookie of cookies) headers.append("set-cookie", cookie);
  return new Response(null, { status: 302, headers });
}

// A login works in Deploy only after Soroi Account confirmed this browser. The person sees two redirects.
export const Route = createFileRoute("/unlock")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        if (!env.DEPLOY_RELAY_SECRET) return redirectTo("/");
        const params = new URL(request.url).searchParams;
        const ticket = params.get("ticket");
        if (!ticket) {
          const state = randomBytes(24).toString("base64url");
          return redirectTo(accountUrl(`/unlock?state=${state}`), [
            unlockStateCookie(
              state,
              safeRedirectPath(params.get("next") ?? undefined),
            ),
          ]);
        }

        const path = pathOfTicket(request.headers, ticket);
        const viewer = path ? await sessionViewer(request.headers) : null;
        if (!path || !viewer) {
          // A second tab may have finished first.
          if (await viewerFromHeaders(request.headers)) return redirectTo("/");
          return new Response(
            'Soroi Deploy could not confirm this browser. <a href="/unlock">Try again</a>',
            { status: 403, headers: { "content-type": "text/html" } },
          );
        }

        const access = await workspaceAccess(
          db,
          viewer.user.id,
          viewer.session.workspaceId,
        );
        // The guard of "/" sends a person without Deploy on. Their browser stays locked, so the
        // first login with access is still reported.
        if (!access.ok) return redirectTo("/");
        if (!isKnownBrowser(request.headers, viewer.user.id)) {
          await recordEvent(db, {
            workspaceId: access.workspace.id,
            actor: {
              type: "user",
              id: viewer.user.id,
              label: viewer.user.name,
            },
            type: "account.new_browser",
            subject: {
              type: "workspace",
              id: access.workspace.id,
              label: viewer.user.email,
            },
            ip: clientIp(request),
            userAgent: request.headers.get("user-agent"),
          });
        }
        return redirectTo(
          path,
          unlockedCookies(request.headers, viewer.user.id),
        );
      },
    },
  },
});
