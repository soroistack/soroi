import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, expect, it, vi } from "vitest";
import { downloadFeed } from "~/features/feeds/server/fetch";

vi.mock("node:dns/promises", () => ({
  lookup: async () => [{ address: "93.184.216.34", family: 4 }],
}));

let hits = 0;
const server = createServer((_, res) => {
  hits++;
  res.end("BEGIN:VCALENDAR");
});

beforeAll(
  () => new Promise<void>((done) => server.listen(0, "127.0.0.1", done)),
);
afterAll(() => {
  server.close();
});

it("refuses a name that turns private after an earlier lookup said public", async () => {
  const { port } = server.address() as AddressInfo;
  for (const host of ["localhost", "127.0.0.1", "[::ffff:127.0.0.1]"])
    await expect(downloadFeed(`http://${host}:${port}/a.ics`)).rejects.toThrow(
      "This link points to a private network.",
    );
  expect(hits).toBe(0);
});
