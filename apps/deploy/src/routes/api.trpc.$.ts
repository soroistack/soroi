import { reportServerError } from "@soroi/suite/telemetry-server";
import { createFileRoute } from "@tanstack/react-router";
import { fetchRequestHandler } from "@trpc/server/adapters/fetch";
import { env } from "~/platform/env";
import { appRouter } from "~/platform/root-router";
import { createTRPCContext } from "~/platform/trpc";

// Browsers send Origin on every POST. A form post from another site has no JSON body.
function isForeignPost(req: Request) {
  const origin = req.headers.get("origin");
  const type = req.headers.get("content-type") ?? "";
  return (
    (origin !== null && origin !== new URL(env.BASE_URL).origin) ||
    !type.startsWith("application/json")
  );
}

const handler = (req: Request) =>
  fetchRequestHandler({
    endpoint: "/api/trpc",
    router: appRouter,
    req,
    createContext: ({ info }) =>
      createTRPCContext({
        headers: req.headers,
        connectionParams: info.connectionParams,
      }),
    onError({ error, path }) {
      if (error.code === "INTERNAL_SERVER_ERROR") {
        reportServerError(error.cause ?? error, req, { trpc: path ?? "" });
        console.error(`tRPC error on '${path}'`, error);
      }
    },
  });

export const Route = createFileRoute("/api/trpc/$")({
  server: {
    handlers: {
      GET: ({ request }) => handler(request),
      POST: ({ request }) =>
        isForeignPost(request)
          ? new Response("Forbidden", { status: 403 })
          : handler(request),
    },
  },
});
