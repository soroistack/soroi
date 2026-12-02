import { createFileRoute } from "@tanstack/react-router";
import { handleBranches, handleCreateBranch } from "~/features/sync/server/api";

export const Route = createFileRoute("/api/v1/branches")({
  server: {
    handlers: {
      GET: ({ request }) => handleBranches(request),
      POST: ({ request }) => handleCreateBranch(request),
    },
  },
});
