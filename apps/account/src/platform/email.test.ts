import assert from "node:assert/strict";
import { test } from "node:test";
import { accountEmail } from "~/platform/email";
import { parseServerEnv } from "~/platform/env-schema";

const base = {
  VITE_APP_ENV: "production",
  APP_ENV: "production",
  BASE_URL: "https://account.soroi.dev",
  POSTGRES_URL: "postgres://localhost/x",
  AUTH_SECRET: "x".repeat(32),
};

test("production without a Resend key has no e-mail", () => {
  assert.equal(accountEmail(parseServerEnv(base)), false);
  // An empty variable counts as unset.
  assert.equal(
    accountEmail(parseServerEnv({ ...base, RESEND_API_KEY: "" })),
    false,
  );
});

test("a Resend key turns e-mail on", () => {
  const email = accountEmail(
    parseServerEnv({ ...base, RESEND_API_KEY: "re_test" }),
  );
  assert.ok(email);
  assert.equal(email.from, "Soroi <no-reply@soroi.dev>");
});

test("a Soroi Send key sends through Send, not Resend", async (t) => {
  const fetchMock = t.mock.method(globalThis, "fetch", async () =>
    Response.json({ id: "1" }),
  );
  const email = accountEmail(
    parseServerEnv({
      ...base,
      SOROI_DOMAIN: "soroi.dev",
      SOROI_SEND_KEY: "snd_test",
      RESEND_API_KEY: "re_test",
    }),
  );
  assert.ok(email);
  await email.send({
    from: email.from,
    to: "mari@soroi.test",
    subject: "Hi",
    html: "<p>Hi</p>",
    text: "Hi",
  });
  const [url, init] = fetchMock.mock.calls[0]!.arguments as unknown as [
    string,
    RequestInit,
  ];
  assert.equal(url, "https://send.soroi.dev/api/emails");
  assert.equal(
    new Headers(init.headers).get("authorization"),
    "Bearer snd_test",
  );
});

test("development prints e-mails", () => {
  assert.ok(accountEmail(parseServerEnv({ ...base, APP_ENV: "development" })));
});
