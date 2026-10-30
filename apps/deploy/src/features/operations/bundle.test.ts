import { describe, expect, it } from "vitest";
import {
  checkStepOrder,
  findRefs,
  isBundleRef,
  parseRef,
  resolveRefs,
  stepRef,
  sumCosts,
  sumQuotas,
} from "~/features/operations/bundle";

const results = new Map<string, unknown>([
  [
    "server",
    { id: "srv-1", ipv4: "203.0.113.7", ipv6: null, nested: { a: 1 } },
  ],
  ["zone", { id: "zone-1", nameservers: ["a.ns", "b.ns"] }],
]);

describe("bundle references", () => {
  it("builds and parses a reference", () => {
    expect(stepRef("server", "ipv4")).toEqual({ $ref: "server.result.ipv4" });
    expect(parseRef("server.result.nested.a")).toEqual({
      step: "server",
      path: ["nested", "a"],
    });
    expect(parseRef("server.ipv4")).toBeNull();
    expect(parseRef("server.result.")).toBeNull();
    expect(parseRef("Server.result.ipv4")).toBeNull();
  });

  it("only treats a lone $ref key as a reference", () => {
    expect(isBundleRef({ $ref: "a.result.b" })).toBe(true);
    expect(isBundleRef({ $ref: "a.result.b", other: 1 })).toBe(false);
    expect(isBundleRef({ $ref: 1 })).toBe(false);
    expect(isBundleRef(["a.result.b"])).toBe(false);
  });

  it("resolves references deep in objects and arrays", () => {
    const input = {
      zoneId: stepRef("zone", "id"),
      name: "@",
      values: [stepRef("server", "ipv4"), "198.51.100.1"],
      deep: { value: stepRef("server", "nested", "a") },
    };
    expect(findRefs(input)).toHaveLength(3);
    expect(resolveRefs(input, results)).toEqual({
      ok: true,
      value: {
        zoneId: "zone-1",
        name: "@",
        values: ["203.0.113.7", "198.51.100.1"],
        deep: { value: 1 },
      },
    });
  });

  it("fails on a missing step, a missing field or an empty value", () => {
    expect(resolveRefs(stepRef("database", "id"), results)).toEqual({
      ok: false,
      message: 'Step "database" has no result yet.',
    });
    expect(resolveRefs(stepRef("server", "ipv6"), results)).toEqual({
      ok: false,
      message: 'Step "server" returned no ipv6.',
    });
    expect(resolveRefs(stepRef("server", "missing"), results).ok).toBe(false);
  });

  it("never reads through the prototype", () => {
    expect(resolveRefs(stepRef("server", "constructor"), results).ok).toBe(
      false,
    );
    expect(resolveRefs(stepRef("server", "toString"), results).ok).toBe(false);
  });

  it("allows references only to earlier steps", () => {
    expect(
      checkStepOrder([
        { key: "server", input: {} },
        { key: "record", input: { value: stepRef("server", "ipv4") } },
      ]),
    ).toEqual({ ok: true });
    expect(
      checkStepOrder([
        { key: "record", input: { value: stepRef("server", "ipv4") } },
        { key: "server", input: {} },
      ]),
    ).toMatchObject({ ok: false });
    expect(
      checkStepOrder([{ key: "self", input: stepRef("self", "id") }]),
    ).toMatchObject({ ok: false });
    expect(
      checkStepOrder([
        { key: "a", input: {} },
        { key: "a", input: {} },
      ]),
    ).toMatchObject({ ok: false, message: 'Step key "a" is used twice.' });
    expect(checkStepOrder([])).toMatchObject({ ok: false });
  });
});

describe("bundle sums", () => {
  it("adds the cost of every step and names lines after their step", () => {
    const cost = sumCosts([
      {
        title: "Server",
        cost: {
          lines: [
            { label: "CX23", monthlyCents: 500 },
            { label: "IPv4", monthlyCents: 60 },
          ],
          monthlyCents: 560,
        },
      },
      { title: "Domain", cost: { lines: [], monthlyCents: 0 } },
      {
        title: "Database",
        cost: {
          lines: [{ label: "IPv4", monthlyCents: 60 }],
          monthlyCents: 60,
        },
      },
    ]);
    expect(cost.monthlyCents).toBe(620);
    expect(cost.lines.map((line) => line.label)).toEqual([
      "Server: CX23",
      "Server: IPv4",
      "Database: IPv4",
    ]);
  });

  it("adds quota counters and keeps the strictest server type", () => {
    expect(
      sumQuotas([
        { servers: 1, serverType: "cx23", primaryIpv4: 1 },
        undefined,
        {
          managedDatabases: 1,
          volumeGb: 20,
          primaryIpv4: 1,
          serverType: "ccx13",
        },
        { volumeGb: 50 },
      ]),
    ).toEqual({
      servers: 1,
      volumeGb: 70,
      managedDatabases: 1,
      primaryIpv4: 2,
      serverType: "ccx13",
    });
    expect(sumQuotas([undefined, undefined])).toBeUndefined();
  });
});
