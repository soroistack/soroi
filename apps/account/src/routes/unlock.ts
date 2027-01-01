import { signUnlockTicket } from "@soroi/suite/browser-lock";
import { appUrl } from "@soroi/suite/urls";
import { createFileRoute } from "@tanstack/react-router";
import { auth } from "~/platform/auth";
import { sessionToken } from "~/platform/browser-lock";
import { env } from "~/platform/env";

// Not Response.redirect(): its headers are immutable, and a renewed session cookie must go out too.
const redirectTo = (location: string) =>
  new Response(null, {
    status: 302,
    headers: { location, "cache-control": "no-store" },
  });

// Soroi Deploy and Soroi Mail send a browser here before they let it in. Account confirms the login with a one-minute ticket.
export const Route = createFileRoute("/unlock")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const params = new URL(request.url).searchParams;
        const state = params.get("state");
        const app = params.get("app") === "mail" ? "mail" : "deploy";
        const secret =
          app === "mail" ? env.MAIL_RELAY_SECRET : env.DEPLOY_RELAY_SECRET;
        if (!secret || !state) return new Response(null, { status: 404 });
        const token = sessionToken(request);
        const user = token ? await auth.user() : null;
        if (!token || !user) {
          const back = `/unlock?app=${app}&state=${encodeURIComponent(state)}`;
          return redirectTo(`/login?next=${encodeURIComponent(back)}`);
        }
        const ticket = signUnlockTicket(secret, {
          app,
          state,
          sessionToken: token,
        });
        return redirectTo(
          appUrl(
            app,
            env.SOROI_DOMAIN,
            `/unlock?ticket=${encodeURIComponent(ticket)}`,
          ),
        );
      },
    },
  },
});
