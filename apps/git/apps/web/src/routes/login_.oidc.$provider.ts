import { createFileRoute } from "@tanstack/react-router";
import { startOidcLogin } from "~/features/accounts/server/oidc-routes";

export const Route = createFileRoute("/login_/oidc/$provider")({
  server: {
    handlers: {
      GET: ({ request, params }) => startOidcLogin(request, params.provider),
    },
  },
});
