import { createFileRoute } from "@tanstack/react-router";
import {
  handleImport,
  importPreflight,
} from "~/features/documents/server/http";

export const Route = createFileRoute("/api/import")({
  server: {
    handlers: {
      OPTIONS: ({ request }) => importPreflight(request),
      POST: ({ request }) => handleImport(request),
    },
  },
});
