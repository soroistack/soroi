import { createFileRoute } from "@tanstack/react-router";
import { sqlite } from "~/platform/db";

export const Route = createFileRoute("/api/health")({
  server: {
    handlers: {
      GET: () => {
        try {
          sqlite.prepare("select 1").get();
          return Response.json({ ok: true });
        } catch {
          return Response.json({ ok: false }, { status: 503 });
        }
      },
    },
  },
});
