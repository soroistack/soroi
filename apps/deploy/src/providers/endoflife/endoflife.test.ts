import { describe, expect, it } from "vitest";
import { createEndOfLifeClient } from "~/providers/endoflife/client";

const BODY = {
  schema_version: "1.2.0",
  result: {
    name: "nodejs",
    releases: [
      {
        name: "24",
        isLts: true,
        isEol: false,
        eolFrom: "2028-04-30",
        latest: { name: "24.11.1", date: "2026-11-11", link: null },
      },
      { name: "0.12", isEol: true, eolFrom: null, latest: null },
    ],
  },
};

describe("endoflife.date client", () => {
  it("maps release lines", async () => {
    const urls: string[] = [];
    const client = createEndOfLifeClient({
      fetch: (input) => {
        urls.push(typeof input === "string" ? input : (input as URL).href);
        return Promise.resolve(Response.json(BODY));
      },
    });
    expect(await client.releaseLines("nodejs")).toEqual([
      {
        name: "24",
        lts: true,
        eol: false,
        eolFrom: "2028-04-30",
        latest: "24.11.1",
        latestDate: "2026-11-11",
      },
      {
        name: "0.12",
        lts: false,
        eol: true,
        eolFrom: null,
        latest: null,
        latestDate: null,
      },
    ]);
    expect(urls).toEqual(["https://endoflife.date/api/v1/products/nodejs/"]);
  });

  it("throws on an error answer and refuses odd product names", async () => {
    const client = createEndOfLifeClient({
      fetch: () => Promise.resolve(new Response("no", { status: 503 })),
    });
    await expect(client.releaseLines("nodejs")).rejects.toThrow("503");
    await expect(client.releaseLines("../x")).rejects.toThrow(
      "Invalid product",
    );
  });
});
