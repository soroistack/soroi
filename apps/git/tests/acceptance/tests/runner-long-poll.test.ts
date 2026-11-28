import { expect, test } from "vitest";
import { client } from "../harness/api";
import { protocolRunner } from "../harness/runner";
import { useServer } from "../harness/server";

const server = useServer();

// Its own file, because the server holds the request for up to 25 seconds and other files run meanwhile.
test("with no job waiting, the server holds the request open, then answers 204 with no body", async () => {
  const alice = await server.newUser("alice");
  const runner = await protocolRunner(server, alice, "idle");
  const started = Date.now();
  const res = await client(server.url, runner.token).post("/api/v1/runner/jobs/request", { version: "0.0.0-test", concurrency: 1 });
  const waited = Date.now() - started;
  expect(res.status).toBe(204);
  expect(res.text).toBe("");
  expect(waited).toBeGreaterThan(5_000);
  expect(waited).toBeLessThan(40_000);
});
