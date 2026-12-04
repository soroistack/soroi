import { createFileRoute } from "@tanstack/react-router";
import { handleExport } from "~/features/report/server/export-handler";

export const Route = createFileRoute("/api/export")({
  server: { handlers: { GET: ({ request }) => handleExport(request) } },
});
