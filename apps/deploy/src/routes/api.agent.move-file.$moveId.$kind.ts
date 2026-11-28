import { createFileRoute } from "@tanstack/react-router";
import { TRANSFER_TOKEN_HEADER } from "~/features/apps/host-protocol";
import {
  defaultMoveFileStore,
  openMoveFile,
  receiveMoveFile,
} from "~/features/apps/server/move-files";
import { db } from "~/platform/db";

// The encrypted files of an app move: the old server's agent sends them, the new one fetches them.
// Agent token and the move's transfer token only, never a session.
export const Route = createFileRoute("/api/agent/move-file/$moveId/$kind")({
  server: {
    handlers: {
      PUT: async ({ request, params }) => {
        const result = await receiveMoveFile(
          db,
          {
            authorization: request.headers.get("authorization"),
            transferToken: request.headers.get(TRANSFER_TOKEN_HEADER),
            moveId: params.moveId,
            kind: params.kind,
            contentLength: request.headers.get("content-length"),
            body: request.body,
          },
          defaultMoveFileStore(),
        );
        return Response.json(result.body, { status: result.status });
      },
      GET: async ({ request, params }) => {
        const file = await openMoveFile(
          db,
          {
            authorization: request.headers.get("authorization"),
            transferToken: request.headers.get(TRANSFER_TOKEN_HEADER),
            moveId: params.moveId,
            kind: params.kind,
          },
          defaultMoveFileStore(),
        );
        if (!file) {
          return Response.json({ error: "unknown_move" }, { status: 404 });
        }
        return new Response(file.body, {
          headers: {
            "content-type": "application/octet-stream",
            "content-length": String(file.size),
            "cache-control": "no-store",
          },
        });
      },
    },
  },
});
