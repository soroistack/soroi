import { sql } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import {
  authenticateOverlay,
  createOverlayGrant,
} from "~/features/overlay/server/service";
import { db, pool } from "~/platform/db";
import { resetDatabase, seedProject } from "~/platform/test-database";

let projectId = "";
let userId = "";
let workspaceId = "";

beforeEach(async () => {
  await resetDatabase();
  ({ projectId, userId, workspaceId } = await seedProject());
  await db.execute(
    sql`insert into auth.members (workspace_id, user_id, role) values (${workspaceId}, ${userId}, 'member')`,
  );
});

afterAll(() => pool.end());

function request(token: string, origin: string | null) {
  const headers = new Headers({ Authorization: `Bearer ${token}` });
  if (origin) headers.set("Origin", origin);
  return new Request("http://copydeck.test/api/overlay/texts", { headers });
}

describe("overlay grants", () => {
  it("work only from the origin they were made for", async () => {
    const { token } = await createOverlayGrant(db, {
      projectId,
      userId,
      origin: "https://staging.shop.test",
    });
    expect(
      await authenticateOverlay(
        db,
        request(token, "https://staging.shop.test"),
      ),
    ).toMatchObject({ projectId, userId, userName: "Mari Maasikas" });
    expect(
      await authenticateOverlay(db, request(token, "https://evil.test")),
    ).toBeNull();
    expect(await authenticateOverlay(db, request(token, null))).toBeNull();
  });

  it("expire after 12 hours", async () => {
    const start = new Date("2026-11-24T08:00:00Z");
    const { token } = await createOverlayGrant(db, {
      projectId,
      userId,
      origin: "https://staging.shop.test",
      now: start,
    });
    const origin = "https://staging.shop.test";
    const later = new Date(start.getTime() + 11 * 3600_000);
    const tooLate = new Date(start.getTime() + 13 * 3600_000);
    expect(
      await authenticateOverlay(db, request(token, origin), later),
    ).not.toBeNull();
    expect(
      await authenticateOverlay(db, request(token, origin), tooLate),
    ).toBeNull();
  });

  it("end when the person leaves the workspace", async () => {
    const origin = "https://staging.shop.test";
    const { token } = await createOverlayGrant(db, {
      projectId,
      userId,
      origin,
    });
    expect(
      await authenticateOverlay(db, request(token, origin)),
    ).not.toBeNull();
    await db.execute(sql`delete from auth.members where user_id = ${userId}`);
    expect(await authenticateOverlay(db, request(token, origin))).toBeNull();
  });

  it("refuse API tokens and unknown tokens", async () => {
    const origin = "https://staging.shop.test";
    expect(
      await authenticateOverlay(db, request("cdk_abc", origin)),
    ).toBeNull();
    expect(
      await authenticateOverlay(db, request("cdo_unknown", origin)),
    ).toBeNull();
  });
});
