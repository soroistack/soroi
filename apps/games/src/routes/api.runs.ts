import { createFileRoute } from "@tanstack/react-router";
import { boardText } from "~/features/runs/board-text";
import { board, submit } from "~/features/runs/server/service";
import { auth } from "~/platform/auth";

const STATUS = { broken: 400, old: 409, "not-driven": 422, "no-player": 403 };
const PER_MINUTE = 20;
const lately = new Map<string, number[]>();

function tooMany(userId: string) {
  const now = Date.now();
  const times = (lately.get(userId) ?? []).filter((at) => now - at < 60_000);
  lately.set(userId, [...times, now]);
  if (lately.size > 10_000) lately.clear();
  return times.length >= PER_MINUTE;
}

export const Route = createFileRoute("/api/runs")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const user = await auth.withRequest(request).user();
        if (!user) return new Response("Sign in", { status: 401 });
        if (tooMany(user.id)) return new Response("Wait", { status: 429 });
        const result = await submit(user.id, await request.text());
        if (!result.ok)
          return new Response(result.error, { status: STATUS[result.error] });
        return new Response(boardText(await board(result.track, user.id)));
      },
    },
  },
});
