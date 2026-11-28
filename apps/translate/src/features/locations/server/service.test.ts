import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { MAX_PLACES_PER_KEY } from "~/features/locations/locations";
import {
  addLocation,
  guidesForOrigin,
  recordSeen,
} from "~/features/locations/server/service";
import { applyChanges } from "~/features/translations/server/apply-changes";
import { getKeyDetail } from "~/features/translations/server/queries";
import { db, pool } from "~/platform/db";
import { resetDatabase, seedProject } from "~/platform/test-database";

let projectId = "";
let userId = "";
const origin = "https://staging.shop.test";

beforeEach(async () => {
  await resetDatabase();
  ({ projectId, userId } = await seedProject());
  await applyChanges(
    db,
    {
      projectId,
      actor: { userId, source: "web" },
      message: "Checkout texts",
      edits: [
        { type: "createKey", key: "checkout.pay", description: "" },
        { type: "createKey", key: "nav.home", description: "" },
      ],
    },
    { createMissingKeys: true },
  );
});

afterAll(() => pool.end());

function seen(url: string, keys: string[], from = origin) {
  return recordSeen(db, {
    projectId,
    origin: from,
    url,
    title: "Checkout",
    keys,
    userId,
  });
}

async function places(key: string) {
  return (await getKeyDetail(db, projectId, key))?.locations ?? [];
}

describe("recordSeen", () => {
  it("records each page once per key, without the hash", async () => {
    expect(
      await seen(`${origin}/checkout?step=2#top`, ["checkout.pay", "nope"]),
    ).toEqual({ recorded: 1 });
    await seen(`${origin}/checkout?step=2`, ["checkout.pay"]);
    expect(await places("checkout.pay")).toMatchObject([
      {
        url: `${origin}/checkout?step=2`,
        title: "Checkout",
        seenBy: "Mari Maasikas",
      },
    ]);
  });

  it("refuses pages on another origin than the grant's", async () => {
    expect(await seen("https://evil.test/x", ["checkout.pay"])).toEqual({
      recorded: 0,
    });
    expect(await seen("javascript:alert(1)", ["checkout.pay"])).toEqual({
      recorded: 0,
    });
    expect(await places("checkout.pay")).toEqual([]);
  });

  it("keeps the newest pages, and every page with steps", async () => {
    await addLocation(db, {
      projectId,
      key: "nav.home",
      url: `${origin}/account`,
      steps: "Sign in as demo@shop.test",
    });
    for (let i = 0; i < MAX_PLACES_PER_KEY + 3; i++) {
      await seen(`${origin}/page-${i}`, ["nav.home"]);
    }
    const list = await places("nav.home");
    expect(list).toHaveLength(MAX_PLACES_PER_KEY + 1);
    expect(list[0]).toMatchObject({ url: `${origin}/account` });
    expect(list.some((place) => place.url.endsWith("/page-0"))).toBe(false);
  });
});

describe("guidesForOrigin", () => {
  it("gives the steps for pages on the editor's origin only", async () => {
    await addLocation(db, {
      projectId,
      key: "checkout.pay",
      url: `${origin}/checkout`,
      steps: "Add any product to the cart",
    });
    await addLocation(db, {
      projectId,
      key: "checkout.pay",
      url: "http://localhost:3000/checkout",
      steps: "Local only",
    });
    expect(await guidesForOrigin(db, projectId, origin)).toEqual({
      "checkout.pay": [
        {
          url: `${origin}/checkout`,
          title: "",
          steps: "Add any product to the cart",
        },
      ],
    });
  });
});
