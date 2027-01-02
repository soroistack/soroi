import type { ApiDocInput } from "~/features/api-doc/api-doc";
import type { Actor } from "~/platform/actor";
import { afterAll, beforeAll, expect, it } from "vitest";
import { dropOwner, makeOwner } from "~/features/members/server/test-people";
import {
  createProject,
  patchDoc,
  replaceDoc,
} from "~/features/projects/server/service";
import {
  choose,
  chooseServer,
  publicEndpointPage,
  publicFlowPage,
  publicSite,
  publish,
  unpublish,
} from "~/features/publishing/server/service";
import { db, pool } from "~/platform/db";

// Every private part has the word PRIVATE in it, so one search finds a leak in any field.
const doc: ApiDocInput = {
  name: "Kohvik API",
  watch: ["src/PRIVATE-watch"],
  servers: [
    { name: "Live", url: "https://api.kohvik.test", live: true },
    { name: "PRIVATE staging", url: "https://PRIVATE-staging.kohvik.test" },
  ],
  headers: { Authorization: "Bearer {{token}}" },
  values: [
    { name: "token", about: "Comes from sign-in", secret: true },
    { name: "PRIVATE-value", about: "PRIVATE value" },
  ],
  endpoints: [
    {
      method: "POST",
      path: "/orders",
      group: "Orders",
      auth: true,
      source: "src/PRIVATE-source.ts:42",
      body: { example: { count: 2 } },
      responses: [
        {
          status: 201,
          fields: [{ name: "id", type: "integer", about: "The order number" }],
          example: { id: 118 },
        },
      ],
      cases: [{ name: "PRIVATE case", body: "PRIVATE", expect: 422 }],
    },
    {
      method: "POST",
      path: "/photos",
      body: {
        type: "multipart",
        example: { photo: "@/home/PRIVATE-folder/bun.jpg" },
      },
    },
    {
      method: "GET",
      path: "/PRIVATE-admin",
      name: "PRIVATE",
      group: "PRIVATE",
    },
  ],
  flows: [
    {
      id: "checkout",
      name: "Buy a coffee",
      steps: [
        {
          call: "POST /orders",
          note: "Order",
          inside: [{ to: "PRIVATE database", does: "PRIVATE lock" }],
        },
        { call: "POST /photos", body: { photo: "@C:\\PRIVATE\\bun.jpg" } },
      ],
    },
    {
      id: "PRIVATE-flow",
      name: "PRIVATE flow",
      steps: [{ call: "POST /orders" }, { call: "GET /PRIVATE-admin" }],
    },
  ],
};

let owner: Actor;
let stranger: Actor;
let page: { id: string; slug: string };

const nobody = async () => null;

beforeAll(async () => {
  owner = await makeOwner();
  stranger = await makeOwner();
  page = await createProject(
    db,
    owner,
    // The desktop app may send these by mistake. They have no place in the description.
    { ...doc, folder: "/home/PRIVATE", tokens: { token: "PRIVATE" } },
    "app",
  );
  const { id } = page;
  await choose(db, owner, { id, keys: ["GET /PRIVATE-admin"], shown: false });
  await chooseServer(db, owner, {
    id,
    url: "https://api.kohvik.test",
    shown: true,
  });
});

afterAll(async () => {
  await dropOwner(owner);
  await dropOwner(stranger);
  await pool.end();
});

// Everything a visitor can load, as one text.
async function everythingPublic() {
  const site = await publicSite(db, page.slug, nobody);
  const endpoints = site.outline.groups.flatMap((group) => group.endpoints);
  return JSON.stringify([
    site,
    ...(await Promise.all(
      endpoints.map((item) =>
        publicEndpointPage(db, page.slug, item.slug, nobody),
      ),
    )),
    ...(await Promise.all(
      site.outline.flows.map((flow) =>
        publicFlowPage(db, page.slug, flow.id, nobody),
      ),
    )),
  ]);
}

it("shows an unpublished page to nobody but its workspace", async () => {
  await expect(publicSite(db, page.slug, nobody)).rejects.toThrow(
    "no such page",
  );
  await expect(
    publicEndpointPage(
      db,
      page.slug,
      "post-orders",
      async () => stranger.userId,
    ),
  ).rejects.toThrow("no such page");
  const preview = await publicSite(db, page.slug, async () => owner.userId);
  expect(preview.preview).toBe(true);
});

it("never lets a private part out", async () => {
  await publish(db, owner, { id: page.id, version: 1 });
  const all = await everythingPublic();
  expect(all).toContain("https://api.kohvik.test");
  expect(all).toContain("Buy a coffee");
  expect(all).toContain('"@bun.jpg"');
  expect(all).not.toContain("PRIVATE");
  expect(all).not.toMatch(/"(source|watch|folder|inside|cases|live|secret)"/);

  await expect(
    publicEndpointPage(db, page.slug, "get-private-admin", nobody),
  ).rejects.toThrow("no such page");
  await expect(
    publicFlowPage(db, page.slug, "PRIVATE-flow", nobody),
  ).rejects.toThrow("no such page");
});

it("keeps what comes in after publishing private until the owner adds it", async () => {
  const added = { method: "GET", path: "/points" };
  await patchDoc(db, owner, page.id, { endpoints: [added] }, "agent");
  expect(await everythingPublic()).not.toContain("/points");
  // A person who still looks at the old list does not publish the new one.
  await unpublish(db, owner, page.id);
  await expect(publish(db, owner, { id: page.id, version: 1 })).rejects.toThrow(
    "changed while you were here",
  );
  await publish(db, owner, { id: page.id, version: 2 });

  // A left-out endpoint that goes away and comes back stays left out.
  await replaceDoc(
    db,
    owner,
    page.id,
    { ...doc, endpoints: [] },
    {
      from: "app",
      baseVersion: 2,
    },
  );
  await replaceDoc(db, owner, page.id, doc, { from: "app", baseVersion: 3 });
  expect(await everythingPublic()).not.toContain("PRIVATE");

  await choose(db, owner, {
    id: page.id,
    keys: ["POST /orders"],
    shown: false,
  });
  expect(await everythingPublic()).not.toContain("/orders");
});
