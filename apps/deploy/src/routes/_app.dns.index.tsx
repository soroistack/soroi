import { createFileRoute, redirect } from "@tanstack/react-router";

// DNS pages moved to /domains. Old links keep working.
export const Route = createFileRoute("/_app/dns/")({
  beforeLoad: () => {
    throw redirect({ to: "/domains", statusCode: 301 });
  },
});
