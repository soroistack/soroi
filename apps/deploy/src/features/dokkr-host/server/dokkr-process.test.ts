import { describe, expect, it } from "vitest";
import {
  dokkrServerIdOf,
  parseDeployHistory,
} from "~/features/dokkr-host/server/dokkr-process";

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

describe("parseDeployHistory", () => {
  it("reads one deploy per line and skips broken lines", () => {
    expect(
      parseDeployHistory(
        "2026-11-24T10:25:32Z 5c2d941\n\nnot a line\n2026-11-24T11:00:00Z abc1234\n",
      ),
    ).toEqual([
      { at: new Date("2026-11-24T10:25:32Z"), commit: "5c2d941" },
      { at: new Date("2026-11-24T11:00:00Z"), commit: "abc1234" },
    ]);
  });

  it("keeps the newest deploys", () => {
    const text = ["01", "02", "03"]
      .map((day) => `2026-11-${day}T00:00:00Z c${day}`)
      .join("\n");
    expect(parseDeployHistory(text, 2).map((deploy) => deploy.commit)).toEqual([
      "c02",
      "c03",
    ]);
  });
});
