import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, test } from "node:test";
import express from "express";
import Fastify from "fastify";
import { Hono } from "hono";
import { apis as expressApis } from "../dist/express.js";
import { apis as fastifyApis } from "../dist/fastify.js";
import { apis as honoApis } from "../dist/hono.js";
import { apis as nextApis } from "../dist/next.js";
import { type ApiRead, readApi } from "../src/reading/read-api.ts";

const shop = (name: string) => join(import.meta.dirname, "shops", name);
const orders = ["GET /api/orders", "POST /api/orders", "GET /api/orders/{id}", "DELETE /api/orders/{id}"];

function endpoint(api: ApiRead, key: string) {
  const found = api.endpoints.find(({ method, path }) => `${method} ${path}` === key);
  assert.ok(found, key);
  return found;
}

function answer(api: ApiRead, key: string, status: number) {
  return endpoint(api, key).responses.find((response) => response.status === status);
}

const shops = [
  { name: "express", health: "/health", header: "x-shop-key", missing: { message: "Order was not found." } },
  {
    name: "fastify",
    health: "/health",
    header: "x-shop-key",
    missing: { statusCode: 404, error: "Not Found", message: "There is no such order." },
  },
  { name: "hono", health: "/api/health", header: "Authorization", missing: "There is no such order." },
  {
    name: "nest",
    health: "/api/health",
    header: "x-shop-key",
    missing: { message: "There is no order 118.", error: "Not Found", statusCode: 404 },
  },
  { name: "next", health: "/api/health", header: "x-shop-key", missing: { message: "There is no such order." } },
];

for (const { name, health, header, missing } of shops) {
  describe(name, () => {
    const api = readApi(shop(name));

    test("lists the endpoints and their sign-in, without the hidden ones", () => {
      const listed = api.endpoints.map(({ method, path }) => `${method} ${path}`);
      assert.deepEqual(listed.toSorted(), [...orders, `GET ${health}`].toSorted());
      assert.deepEqual(Object.keys(api.headers), [header]);
      assert.equal(endpoint(api, "POST /api/orders").auth, true);
      assert.equal(endpoint(api, `GET ${health}`).auth, undefined);
      assert.ok(answer(api, "GET /api/orders", 401)?.example);
    });

    test("reads what a call takes", () => {
      const { name: title, about, body } = endpoint(api, "POST /api/orders");
      const quantity = body?.fields.find((field) => field.name === "lines[].quantity");
      assert.equal(title, "Place an order");
      assert.equal(about, "The order waits 15 minutes for its payment.");
      assert.deepEqual(quantity, { name: "lines[].quantity", type: "integer", about: "Between 1 and 20.", options: undefined, required: true });
      assert.deepEqual(body?.fields.find((field) => field.name === "delivery")?.options, ["home", "locker"]);
      const page = endpoint(api, "GET /api/orders").params?.find((param) => param.name === "page");
      assert.equal(page?.type, "integer");
    });

    test("reads the answers and the errors of helper functions", () => {
      const fields = answer(api, "POST /api/orders", 201)?.fields ?? [];
      const typed = Object.fromEntries(fields.map((field) => [field.name, field.type]));
      assert.equal(typed["lines[].quantity"], "integer");
      assert.equal(typed.paidAt, "date and time or null");
      assert.equal(fields.find((field) => field.name === "total")?.about, "With VAT, in euros.");
      assert.deepEqual(answer(api, "GET /api/orders/{id}", 404)?.example, missing);
      assert.ok(answer(api, "DELETE /api/orders/{id}", 204));
    });
  });
}

test("keeps plain comments and the data of the shop private", () => {
  const text = JSON.stringify(readApi(shop("express")));
  assert.doesNotMatch(text, /private remark/);
  assert.doesNotMatch(text, /189\.9/);
});

describe("the page", () => {
  const start = process.cwd();
  const environment = process.env.NODE_ENV;

  afterEach(() => {
    process.chdir(start);
    process.env.NODE_ENV = environment;
  });

  const open = {
    express: async (settings: { name: string; access?: "everybody" }, path: string) => {
      const server = express().use("/docs", expressApis(settings)).listen(0);
      const address = server.address();
      const port = typeof address === "object" ? address?.port : undefined;
      const response = await fetch(`http://localhost:${port}${path}`);
      const body = await response.text();
      server.close();
      return { status: response.status, body };
    },
    fastify: async (settings: { name: string; access?: "everybody" }, path: string) => {
      const app = Fastify();
      app.register(fastifyApis, { prefix: "/docs", ...settings });
      const response = await app.inject(path);
      return { status: response.statusCode, body: response.body };
    },
    hono: async (settings: { name: string; access?: "everybody" }, path: string) => {
      const response = await new Hono().route("/docs", honoApis(settings)).request(path);
      return { status: response.status, body: await response.text() };
    },
    next: async (settings: { name: string; access?: "everybody" }, path: string) => {
      const file = path.split("/").slice(2);
      const response = await nextApis(settings)(new Request(`http://localhost${path}`), { params: Promise.resolve({ file }) });
      return { status: response.status, body: await response.text() };
    },
  };

  for (const [name, show] of Object.entries(open)) {
    test(`${name} serves it in development and closes it in production`, async () => {
      process.env.NODE_ENV = "development";
      process.chdir(shop(name));
      assert.match((await show({ name: "Shop <API>" }, "/docs")).body, /<title>Shop &lt;API>[\s\S]*src="\/docs\/apis\.js\?v=\w+"[\s\S]*data-doc="\/docs\/apis\.json"/);
      assert.equal(JSON.parse((await show({ name: "Shop API" }, "/docs/apis.json")).body).endpoints.length, 5);
      process.env.NODE_ENV = "production";
      for (const path of ["/docs", "/docs/apis.json"]) assert.equal((await show({ name: "Shop API" }, path)).status, 404);
      delete process.env.NODE_ENV;
      assert.equal((await show({ name: "Shop API" }, "/docs")).status, 404);
    });
  }

  test("reads the saved file in production", async () => {
    const folder = await mkdtemp(join(tmpdir(), "soroi-apis-"));
    process.chdir(folder);
    process.env.NODE_ENV = "production";
    writeFileSync("soroi-apis.json", JSON.stringify(readApi(shop("express"))));
    const saved = JSON.parse((await open.hono({ name: "Shop API", access: "everybody" }, "/docs/apis.json")).body);
    assert.equal(saved.endpoints.length, 5);
    process.chdir(start);
    await rm(folder, { recursive: true });
  });
});
