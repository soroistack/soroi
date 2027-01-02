// The Node build: what `import "@soroi/sdk/..."` gives a server.
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { connect } from "node:net";
import { test } from "node:test";
import { mockFetch } from "./fetch-mock.ts";

const http = mockFetch();
const { createSoroi, SoroiError } = await import("@soroi/sdk/server");
const Errors = await import("@soroi/sdk/errors");
const { email, createEmail } = await import("@soroi/sdk/email");
const { issues } = await import("@soroi/sdk/issues");
const { analytics } = await import("@soroi/sdk/analytics");

test("the node build of @soroi/sdk/errors sends a DSN event without createSoroi", async () => {
  Errors.init({ dsn: "https://abc123@errors.example.com/shop", environment: "test" });
  Errors.captureException(new Error("dsn boom"));
  await Errors.flush();
  const [call] = http.take();
  assert.equal(call?.url, "https://errors.example.com/api/shop/events?key=abc123");
  const event = JSON.parse(call.body);
  assert.equal(event.platform, "node");
  assert.equal(event.sdk.name, "soroi.js");
  assert.equal(event.exception.message, "dsn boom");
});

// Errors keeps one setup per process, so each test sets it up again.
const setup = () =>
  createSoroi({
    key: "sk_secret",
    environment: "test",
    use: [Errors.errors(), email({ name: "Acme", replyTo: "hi@acme.test" }), issues()],
  });
const soroi = { email: setup().email, issues: setup().issues };

test("server errors send the secret key in a header, never in the URL", async () => {
  const soroi = setup();
  soroi.errors.captureException(new Error("key boom"));
  await soroi.errors.flush();
  const [call] = http.take();
  assert.equal(call?.url, "https://monitor.soroi.dev/api/sdk/events");
  assert.equal(call.headers["x-soroi-key"], "sk_secret");
  assert.equal(JSON.parse(call.body).environment, "test");
});

test("a 4xx answer to a request is no error, a 5xx is", async () => {
  setup();
  const request = new Request("http://localhost/%c0");
  const badRequest = Object.assign(new Error("Bad Request"), { status: 400 });
  const crash = Object.assign(new Error("Server Error"), { status: 500 });
  Errors.captureRequestError(badRequest, request);
  Errors.captureRequestError(crash, request);
  await Errors.flush();
  const calls = http.take();
  assert.equal(calls.length, 1);
  assert.equal(JSON.parse(calls[0]!.body).exception.message, "Server Error");
});

test("console.error sends the logged error, or its text, once", async () => {
  setup();
  const request = new Request("http://localhost/api");
  const logged = new Error("idle connection closed");
  const cause = new Error("query failed");
  console.error("Postgres", logged);
  console.error("Sending mail failed");
  console.error("tRPC error", new Error("wrapper", { cause }));
  Errors.captureRequestError(cause, request);
  await Errors.flush();
  const events = http.take().map((call) => JSON.parse(call.body));
  assert.deepEqual(
    events.map((event) => event.exception?.message ?? event.message).sort(),
    ["Sending mail failed", "idle connection closed", "query failed"],
  );
  assert.ok(events.every((event) => event.level === "error"));
  assert.equal(events.find((event) => event.exception?.message === "query failed").request.method, "GET");
});

test("console.error finds the error inside a logged object and never sends the object", async () => {
  setup();
  console.error("<< query #1 shop", { result: new Error("Shop is away"), elapsedMs: 3 });
  console.error("Saving failed", { token: "secret" });
  await Errors.flush();
  const calls = http.take();
  assert.deepEqual(
    calls.map((call) => JSON.parse(call.body)).map((event) => event.exception?.message ?? event.message).sort(),
    ["Saving failed", "Shop is away"],
  );
  for (const call of calls) assert.doesNotMatch(call.body, /secret"|\[object/);
});

test("a visitor who closes the page is no error, a dropped answer from another server is", async () => {
  setup();
  const server = createServer((request, response) => {
    request.on("error", (error) => Errors.captureException(new Error("aborted", { cause: error })));
    request.resume();
    response.on("close", () => server.emit("visitor-left"));
  });
  await new Promise<void>((resolve) => server.listen(0, resolve));
  const { port } = server.address() as { port: number };
  const left = new Promise((resolve) => server.once("visitor-left", resolve));
  const socket = connect(port, "127.0.0.1", () =>
    socket.write("POST / HTTP/1.1\r\nHost: x\r\nContent-Length: 10\r\n\r\nabc", () => socket.destroy()),
  );
  await left;
  Errors.captureException(new DOMException("This operation was aborted", "AbortError"));
  await Errors.flush();
  server.close();
  assert.deepEqual(
    http.take().map((call) => JSON.parse(call.body).exception.message),
    ["This operation was aborted"],
  );
});

test("server errors send addresses without the query", async () => {
  setup();
  const request = new Request("http://localhost/auth/verify?token=mail-token", {
    headers: { referer: "http://localhost/reset-password?token=mail-token" },
  });
  Errors.captureRequestError(new Error("Database is away"), request);
  await Errors.flush();
  const event = JSON.parse(http.take()[0]?.body ?? "{}");
  assert.equal(event.request.url, "http://localhost/auth/verify");
  assert.equal(event.request.headers.referer, "http://localhost/reset-password");
});

test("server errors send to a named project of the key's workspace", async () => {
  createSoroi({ key: "sk_secret", use: [Errors.errors({ project: "api" })] });
  Errors.captureMessage("hello", "error");
  await Errors.flush();
  const [call] = http.take();
  assert.equal(call?.url, "https://monitor.soroi.dev/api/sdk/events?project=api");
});

test("email posts to Soroi Account with the secret key", async () => {
  http.answer(Response.json({ id: "mail-1" }));
  const sent = await soroi.email.send({ to: "ann@example.com", subject: "Hi", text: "Hello" });
  assert.deepEqual(sent, { id: "mail-1" });
  const [call] = http.take();
  assert.equal(call?.url, "https://account.soroi.dev/api/sdk/email");
  assert.equal(call.headers.authorization, "Bearer sk_secret");
  assert.deepEqual(JSON.parse(call.body), {
    to: "ann@example.com",
    subject: "Hi",
    text: "Hello",
    name: "Acme",
    replyTo: "hi@acme.test",
  });
});

test("a key from Soroi Send sends from the own domain", async () => {
  const shop = createSoroi({
    key: "sk_secret",
    use: [email({ key: "snd_shop", from: "Acme <orders@acme.test>", replyTo: "hi@acme.test" })],
  });
  await shop.email.send({
    to: "ann@example.com",
    subject: "Your invoice",
    text: "Thanks!",
    attachments: [{ filename: "invoice.txt", content: new TextEncoder().encode("12 €") }],
  });
  const [call] = http.take();
  assert.equal(call?.url, "https://send.soroi.dev/api/emails");
  assert.equal(call.headers.authorization, "Bearer snd_shop");
  assert.deepEqual(JSON.parse(call.body), {
    to: "ann@example.com",
    subject: "Your invoice",
    text: "Thanks!",
    from: "Acme <orders@acme.test>",
    reply_to: "hi@acme.test",
    attachments: [{ filename: "invoice.txt", content: "MTIg4oKs" }],
  });

  http.answer(
    Response.json({ statusCode: 403, message: "The acme.test domain is not confirmed." }, { status: 403 }),
  );
  await assert.rejects(shop.email.send({ to: "ann@example.com", subject: "x", text: "x" }), /not confirmed/);
  http.take();
});

test("the project key refuses a sender of its own instead of dropping it", async () => {
  const mail = createEmail({ key: "sk_secret", from: "orders@acme.test" });
  await assert.rejects(mail.send({ to: "a@example.com", subject: "x", text: "x" }), /key from Soroi Send/);
  assert.equal(http.calls.length, 0);
});

test("issues posts to Soroi Issues and returns the id", async () => {
  http.answer(Response.json({ id: "WEB-12", url: "https://issues.soroi.dev/issue/WEB-12" }));
  const created = await soroi.issues.create({ team: "WEB", title: "Checkout fails" });
  assert.equal(created.id, "WEB-12");
  assert.equal(http.take()[0]?.url, "https://issues.soroi.dev/api/sdk/issues");
});

test("a refused call throws SoroiError with the status and the app's message", async () => {
  http.answer(Response.json({ error: "No team \"NOPE\"." }, { status: 400 }));
  await assert.rejects(soroi.issues.create({ team: "NOPE", title: "x" }), (error) => {
    assert.ok(error instanceof SoroiError);
    assert.equal(error.status, 400);
    assert.equal(error.message, 'No team "NOPE".');
    return true;
  });
  http.take();
});

test("server products refuse the public key before any request", async () => {
  const mail = createEmail({ key: "pk_public" });
  await assert.rejects(mail.send({ to: "a@example.com", subject: "x", text: "x" }), /secret key/);
  assert.equal(http.calls.length, 0);
});

test("domain moves every product to a self-hosted Soroi", async () => {
  const selfHosted = createSoroi({ key: "sk_secret", domain: "soroi.example.com", use: [email()] });
  await selfHosted.email.send({ to: "a@example.com", subject: "x", text: "x" });
  assert.equal(http.take()[0]?.url, "https://account.soroi.example.com/api/sdk/email");
});

test("analytics does nothing on a server", () => {
  const api = createSoroi({ key: "pk_public", use: [analytics()] }).analytics;
  api.pageview();
  assert.equal(http.calls.length, 0);
});

test("the same product twice is an error", () => {
  assert.throws(() => createSoroi({ key: "sk_secret", use: [email(), email()] }), /twice/);
});
