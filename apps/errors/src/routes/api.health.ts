import { createFileRoute } from "@tanstack/react-router";
import { sqlite } from "~/platform/db";
import { pool } from "~/platform/postgres";

export const Route = createFileRoute("/api/health")({
  server: {
    handlers: {
      GET: async () => {
        try {
          sqlite.prepare("select 1").get();
          await pool.query("select 1");
          return Response.json({ ok: true });
        } catch {
          return Response.json({ ok: false }, { status: 503 });
        }
      },
    },
  },
});
