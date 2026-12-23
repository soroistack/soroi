import { randomUUID } from "node:crypto";
import pg from "pg";
import { afterEach, describe, expect, it, vi } from "vitest";
import { handleFind } from "~/features/find/server/api";
import { authUser } from "~/features/find/server/auth-tables";
import { locationShare } from "~/features/find/server/schema";
import { db } from "~/platform/db";

const session = vi.hoisted(() => vi.fn<() => unknown>());
vi.mock("~/platform/auth", () => ({ auth: { session } }));

async function signedIn(method: string, scopes?: string[]) {
  const id = randomUUID();
  await db
    .insert(authUser)
    .values({ id, name: "Mari", email: `mari-${id}@soroi.test` });
  session.mockResolvedValue({ user: { id }, session: { method }, scopes });
  return id;
}

const post = (path: string, body: unknown) =>
  handleFind(
    new Request(`http://map.soroi.localhost:3175/api/find/${path}`, {
      method: "POST",
      body: JSON.stringify(body),
    }),
  );

afterEach(() => void vi.restoreAllMocks());

describe("handleFind", () => {
  it("takes only a phone token with the find scope", async () => {
    await signedIn("token", ["find"]);
    expect((await post("look", {})).status).toBe(200);
    await signedIn("token", ["cli"]);
    expect((await post("look", {})).status).toBe(401);
    // A browser sends its cookie from any soroi.dev page, so a session must not reach locations.
    await signedIn("password");
    expect((await post("look", {})).status).toBe(401);
  });

  it("keeps the position out of the error that goes to the logs", async () => {
    const id = await signedIn("token", ["find"]);
    await db
      .insert(locationShare)
      .values({ ownerId: id, viewerId: randomUUID() });
    // A write that fails in the database: the driver error repeats every value of the query.
    const query = pg.Client.prototype.query as (...args: unknown[]) => unknown;
    vi.spyOn(pg.Client.prototype, "query").mockImplementation(function (
      this: pg.Client,
      ...[config, ...rest]: unknown[]
    ) {
      const { text } = config as { text?: string };
      const broken = text?.startsWith('update "map"."live_location"')
        ? { ...(config as object), text: `${text} broken` }
        : config;
      return query.call(this, broken, ...rest) as never;
    });
    const failed = await post("fixes", {
      fixes: [{ lng: 24.7536, lat: 59.437, accuracy: 10, time: Date.now() }],
      source: "move",
    }).catch((error: unknown) => error);
    expect(failed).toBeInstanceOf(Error);
    const { message, stack, cause } = failed as Error;
    expect(`${message} ${stack} ${JSON.stringify(cause)}`).not.toContain(
      "59.437",
    );
  });
});
