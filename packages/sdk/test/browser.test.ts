// The browser build: what a bundler gives client code. Run with --conditions=browser.
import assert from "node:assert/strict";
import { test } from "node:test";
import { GlobalRegistrator } from "@happy-dom/global-registrator";
import { mockFetch } from "./fetch-mock.ts";

GlobalRegistrator.register({ url: "https://shop.example.com/start" });
// happy-dom says it is automated, and analytics skips automated browsers. A person's browser says false.
Object.defineProperty(navigator, "webdriver", { value: false });
// Without sendBeacon, analytics posts with fetch, so the mock sees it.
Object.defineProperty(navigator, "sendBeacon", { value: undefined });
const http = mockFetch();
const { createSoroi } = await import("@soroi/sdk/client");
const { errors } = await import("@soroi/sdk/errors");
const { analytics } = await import("@soroi/sdk/analytics");

test("@soroi/sdk/server, @soroi/sdk/email and @soroi/sdk/issues fail to load in a browser build", async () => {
  await assert.rejects(import("@soroi/sdk/server"), /for server code/);
  await assert.rejects(import("@soroi/sdk/email"), /for server code/);
  await assert.rejects(import("@soroi/sdk/issues"), /for server code/);
});

test("the client refuses the secret key at run time too", () => {
  assert.throws(
    () => createSoroi({ publicKey: "sk_secret" as string, use: [errors()] }),
    /secret key/,
  );
});

test("the client refuses a server product at run time too", () => {
  const email = { name: "email", runs: "server", setup: () => ({}) } as never;
  assert.throws(() => createSoroi({ publicKey: "pk_public", use: [email] }), /secret key/);
});

const soroi = createSoroi({
  publicKey: "pk_public",
  environment: "test",
  use: [errors({ project: "web" }), analytics({ local: true })],
});

test("analytics counts the first page with the public key", () => {
  const [call] = http.take();
  assert.equal(call?.url, "https://analytics.soroi.dev/api/event");
  const body = JSON.parse(call.body);
  assert.equal(body.k, "pk_public");
  assert.equal(body.u, "https://shop.example.com/start");
  assert.equal(body.e, true);
});

test("analytics counts single-page navigation", () => {
  history.pushState({}, "", "/cart");
  const [call] = http.take();
  const body = JSON.parse(call?.body ?? "{}");
  assert.equal(body.u, "https://shop.example.com/cart");
  assert.equal(body.e, false);
});

test("browser errors send the public key in the URL, so there is no preflight", async () => {
  soroi.errors.captureException(new Error("click boom"));
  await soroi.errors.flush();
  const [call] = http.take();
  assert.equal(call?.url, "https://monitor.soroi.dev/api/sdk/events?project=web&key=pk_public");
  assert.equal(call.headers["content-type"], "text/plain");
  assert.equal(call.headers["x-soroi-key"], undefined);
  const event = JSON.parse(call.body);
  assert.equal(event.platform, "javascript");
  assert.equal(event.tags.url, "/cart");
});

test("bug reports go to the reports endpoint", async () => {
  http.answer(Response.json({ id: 1 }));
  assert.equal(await soroi.errors.sendReport({ message: "The button does nothing" }), true);
  const [call] = http.take();
  assert.equal(call?.url, "https://monitor.soroi.dev/api/sdk/reports?project=web&key=pk_public");
});

test.after(() => GlobalRegistrator.unregister());
