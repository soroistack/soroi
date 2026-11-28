import { createFileRoute } from "@tanstack/react-router";
import { finishOidcLogin } from "~/features/accounts/server/oidc-routes";

// Only the OIDC callback reaches better-auth's handler. Sign-up and login go through the accounts
// service, so its rules always apply.
export const Route = createFileRoute("/api/auth/oauth2/callback/$providerId")({
  server: {
    handlers: {
      GET: ({ request, params }) => finishOidcLogin(request, params.providerId),
    },
  },
});
