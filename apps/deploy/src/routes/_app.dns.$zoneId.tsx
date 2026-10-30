import { createFileRoute, redirect } from "@tanstack/react-router";

// DNS pages moved to /domains. Old links keep working.
export const Route = createFileRoute("/_app/dns/$zoneId")({
  beforeLoad: ({ params }) => {
    throw redirect({
      to: "/domains/$zoneId",
      params: { zoneId: params.zoneId },
      statusCode: 301,
    });
  },
});
