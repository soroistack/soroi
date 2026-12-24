import { expect, it } from "vitest";
import { Route } from "~/routes/api.sdk.events";

it("refuses a GET on the SDK events API instead of rendering a page", async () => {
  const handlers = Route.options.server?.handlers;
  const any = typeof handlers === "object" ? handlers.ANY : undefined;
  expect(any).toBeTypeOf("function");
  const response = (await any!({
    request: new Request("https://monitor.soroi.dev/api/sdk/events?x"),
  } as never)) as Response;
  expect(response.status).toBe(405);
});
