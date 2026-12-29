import { createFileRoute } from "@tanstack/react-router";
import { boardText } from "~/features/runs/board-text";
import { board } from "~/features/runs/server/service";
import { auth } from "~/platform/auth";

export const Route = createFileRoute("/api/board/$track")({
  server: {
    handlers: {
      GET: async ({ request, params }) => {
        const user = await auth.withRequest(request).user();
        return new Response(boardText(await board(params.track, user?.id)));
      },
    },
  },
});
