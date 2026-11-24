import { describe, expect, it } from "vitest";
import { dokkrServerIdOf } from "~/features/dokkr-host/server/dokkr-process";

const servers = [
  { id: "web", data: { ipv4: "203.0.113.10" } },
  { id: "dokkr", data: { ipv4: "135.181.27.165" } },
  { id: "ipv6-only", data: { ipv4: null } },
];

describe("dokkrServerIdOf", () => {
  it("finds the server whose IPv4 is an address of this host", () => {
    expect(
      dokkrServerIdOf(servers, ["172.17.0.1", "135.181.27.165", "172.18.0.1"]),
    ).toBe("dokkr");
  });

  it("is null when Dokkr runs somewhere it does not manage", () => {
    expect(dokkrServerIdOf(servers, ["157.180.94.129", "172.17.0.1"])).toBe(
      null,
    );
  });
});
