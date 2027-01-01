import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { expect, it } from "vitest";
import { handleEvent } from "~/features/events/server/api";
import { createProject } from "~/features/projects/server/create-project";
import { db } from "~/platform/db";
import { project } from "~/platform/schema";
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

it("stops reading a body over the limit", async () => {
  const { id } = createProject(db, {
    workspaceId: randomUUID(),
    name: "Too large",
    platform: "javascript",
  });
  const { publicKey } = db
    .select({ publicKey: project.publicKey })
    .from(project)
    .where(eq(project.id, id))
    .get()!;
  let sent = 0;
  const body = new ReadableStream<Uint8Array>({
    pull(controller) {
      sent += 65_536;
      if (sent > 50_000_000) controller.close();
      else controller.enqueue(new Uint8Array(65_536));
    },
  });
  const response = await handleEvent(
    new Request(`https://monitor.soroi.dev/api/${id}/events`, {
      method: "POST",
      headers: { "x-monitor-key": publicKey },
      body,
      duplex: "half",
    } as RequestInit),
    id,
  );
  expect(response.status).toBe(413);
  expect(sent).toBeLessThan(1_000_000);
});
