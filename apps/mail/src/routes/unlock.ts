import { randomBytes } from "node:crypto";
import { createFileRoute } from "@tanstack/react-router";
import { accountUrl, pathOnThisSite } from "~/platform/account-links";
import { auth } from "~/platform/auth";
import {
  lockedRequest,
  unlockStateCookie,
  unlockWithTicket,
} from "~/platform/browser-lock";

function redirectTo(location: string, cookies: string[] = []) {
  const headers = new Headers({ location, "cache-control": "no-store" });
  for (const cookie of cookies) headers.append("set-cookie", cookie);
  return new Response(null, { status: 302, headers });
}

export const Route = createFileRoute("/unlock")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        if (await auth.withRequest(lockedRequest(request)).user())
          return redirectTo("/");
        const params = new URL(request.url).searchParams;
        const ticket = params.get("ticket");
        if (!ticket) {
          const state = randomBytes(24).toString("base64url");
          return redirectTo(accountUrl(`/unlock?app=mail&state=${state}`), [
            unlockStateCookie(state, pathOnThisSite(params.get("next"))),
          ]);
        }
        const unlocked = unlockWithTicket(request.headers, ticket);
        if (!unlocked) {
          return new Response(
            'Soroi Mail could not confirm this browser. <a href="/unlock">Try again</a>',
            { status: 403, headers: { "content-type": "text/html" } },
          );
        }
        return redirectTo(unlocked.path, unlocked.cookies);
      },
    },
  },
});
