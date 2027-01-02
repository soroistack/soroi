import { expect, it, vi } from "vitest";
import { Route } from "~/routes/api.event";

vi.mock("~/features/ingest/server/service", () => ({
  recordEvent: () => ({ ok: true }),
}));

it("stops reading a body over the limit", async () => {
  const handlers = Route.options.server?.handlers;
  const post = typeof handlers === "object" ? handlers.POST : undefined;
  let sent = 0;
  const body = new ReadableStream<Uint8Array>({
    pull(controller) {
      sent += 65_536;
      if (sent > 50_000_000) controller.close();
      else controller.enqueue(new Uint8Array(65_536));
    },
  });
  expect(post).toBeTypeOf("function");
  const response = (await post?.({
    request: new Request("https://analytics.soroi.dev/api/event", {
      method: "POST",
      body,
      duplex: "half",
    } as RequestInit),
  } as never)) as Response;
  expect(response.status).toBe(413);
  expect(sent).toBeLessThan(1_000_000);
});
