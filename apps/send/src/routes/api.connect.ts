import { createFileRoute } from "@tanstack/react-router";
import {
  handleConnect,
  handleConnectedDomains,
} from "~/features/connections/server/connect";

export const Route = createFileRoute("/api/connect")({
  server: {
    handlers: {
      GET: ({ request }) => handleConnectedDomains(request),
      POST: ({ request }) => handleConnect(request),
    },
  },
});
