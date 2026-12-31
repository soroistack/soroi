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
const { feedback } = await import("@soroi/sdk/feedback");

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
  use: [errors({ project: "web" }), analytics({ local: true }), feedback()],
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

test("the key in a #fragment and the text of a labelled button never leave the page", async () => {
  history.pushState({}, "", "/s/abc?from=mail#share-key");
  const button = document.createElement("button");
  button.setAttribute("aria-label", "Copy 2FA code");
  button.textContent = "287 082";
  document.body.append(button);
  button.click();
  soroi.errors.captureException(new Error("share boom"));
  await soroi.errors.flush();
  const calls = http.take();
  assert.equal(calls.length, 2);
  for (const call of calls) assert.doesNotMatch(call.body, /share-key|287 082/);
  assert.equal(JSON.parse(calls[0]?.body ?? "{}").u, "https://shop.example.com/s/abc");
  assert.match(calls[1]?.body ?? "", /Copy 2FA code/);
  history.pushState({}, "", "/cart");
  http.take();
});

test("a token in an address never leaves the page", async () => {
  const share = "Zx8-3kQpLm29_vTrYw51AbCd";
  history.pushState({}, "", "/invite?token=reset-token&utm_source=mail");
  await fetch("/_serverFn/abc?payload=%7B%22token%22%3A%22reset-token%22%7D");
  history.pushState({}, "", "/login?next=%2Finvite%3Ftoken%3Dreset-token");
  history.pushState({}, "", `/s/${share}`);
  http.take().forEach((call) => {
    if (call.url.includes("/api/event")) assert.doesNotMatch(call.body, /reset-token|Zx8/);
    if (call.body.includes("/invite")) assert.match(call.body, /utm_source=mail/);
  });
  const error = new Error("No answer from https://shop.example.com/invite?token=reset-token. Is /cart open?");
  error.stack = "Error: x\n    at https://cdn.example.com/invite?token=reset-token:12:3";
  soroi.errors.captureException(error);
  await soroi.errors.sendReport({ message: "I opened /orders?id=5" });
  await soroi.feedback.send({ kind: "bug", message: "It broke" });
  const calls = http.take();
  assert.equal(calls.length, 3);
  for (const call of calls) assert.doesNotMatch(call.body, /reset-token|Zx8/);
  const event = JSON.parse(calls[0]?.body ?? "{}");
  assert.equal(event.request.url, "https://shop.example.com/s/***");
  assert.match(calls[0]?.body ?? "", /GET \/_serverFn\/abc 200/);
  assert.equal(JSON.parse(calls[1]?.body ?? "{}").message, "I opened /orders?id=5");
  history.pushState({}, "", "/cart");
  http.take();
});

test("the code of a Meet call never leaves the page", async () => {
  soroi.errors.captureException(new Error("No answer from https://meet.soroi.dev/abc-defg-hij at /the-best-car"));
  await soroi.errors.flush();
  const { message } = JSON.parse(http.take()[0]?.body ?? "{}").exception;
  assert.equal(message, "No answer from https://meet.soroi.dev/*** at /the-best-car");
});

test("bug reports go to the reports endpoint", async () => {
  http.answer(Response.json({ id: 1 }));
  assert.equal(await soroi.errors.sendReport({ message: "The button does nothing" }), true);
  const [call] = http.take();
  assert.equal(call?.url, "https://monitor.soroi.dev/api/sdk/reports?project=web&key=pk_public");
});

test("feedback goes to Issues, and a bug report names the last error", async () => {
  const eventId = soroi.errors.captureException(new Error("save boom"));
  await soroi.errors.flush();
  http.take();
  assert.equal(await soroi.feedback.send({ kind: "bug", message: " Save fails ", email: "ann@example.com" }), true);
  const [call] = http.take();
  assert.equal(call?.url, "https://issues.soroi.dev/api/sdk/feedback?key=pk_public");
  assert.equal(call.headers["content-type"], "text/plain");
  const body = JSON.parse(call.body);
  assert.equal(body.message, "Save fails");
  assert.equal(body.email, "ann@example.com");
  assert.equal(body.lastEventId, eventId);
  assert.equal(body.tags.url, "/cart");

  await soroi.feedback.send({ kind: "idea", message: "Dark mode" });
  assert.equal(JSON.parse(http.take()[0]?.body ?? "{}").lastEventId, undefined);
});

test("a click inside data-private is not recorded", async () => {
  const list = document.createElement("ul");
  list.setAttribute("data-private", "");
  list.innerHTML = "<li><button>Swedbank · mari</button></li>";
  document.body.append(list);
  list.querySelector("button")?.click();
  soroi.errors.captureException(new Error("private boom"));
  await soroi.errors.flush();
  assert.doesNotMatch(http.take()[0]?.body ?? "Swedbank", /Swedbank/);
});

test("feedback resolves false when it was refused or sent too often", async () => {
  http.answer(Response.json({ error: "Too much feedback." }, { status: 429 }));
  assert.equal(await soroi.feedback.send({ kind: "idea", message: "x" }), false);
  await soroi.feedback.send({ kind: "idea", message: "x" });
  await soroi.feedback.send({ kind: "idea", message: "x" });
  http.take();
  assert.equal(await soroi.feedback.send({ kind: "idea", message: "x" }), false);
  assert.equal(http.take().length, 0);
});

test.after(() => GlobalRegistrator.unregister());
