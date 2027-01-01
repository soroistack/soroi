import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, expect, it, vi } from "vitest";
import { probe } from "~/features/checks/server/probe";

vi.mock("~/platform/env", () => ({ env: { APP_ENV: "production" } }));
vi.mock("node:dns/promises", () => ({
  lookup: async () => [{ address: "93.184.216.34", family: 4 }],
}));

let hits = 0;
const server = createServer((_, res) => {
  hits++;
  res.end("inside");
});

beforeAll(
  () => new Promise<void>((done) => server.listen(0, "127.0.0.1", done)),
);
afterAll(() => {
  server.close();
});

it("refuses a name that turns private after an earlier lookup said public", async () => {
  const { port } = server.address() as AddressInfo;
  for (const host of ["localhost", "127.0.0.1", "[::ffff:127.0.0.1]"]) {
    const output = await probe({
      url: `http://${host}:${port}/`,
      expectedStatus: null,
      keyword: null,
      slowMs: 2000,
    });
    expect(output.error).toBe("The address points to a private network.");
  }
  expect(hits).toBe(0);
});
