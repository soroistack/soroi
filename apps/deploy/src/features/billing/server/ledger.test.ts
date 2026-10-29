import { describe, expect, it } from "vitest";
import { usageRefsOfResource } from "~/features/billing/server/ledger";

describe("usageRefsOfResource", () => {
  it("covers a server's own, backup and fallback IP lines", () => {
    expect(
      usageRefsOfResource({ projectId: "p", kind: "server", hetznerId: "42" }),
    ).toEqual([
      "p:server:42",
      "p:server_backup:42",
      "p:server_ipv4:42",
      "p:server_ipv6:42",
    ]);
  });

  it("uses the kind itself for other resources", () => {
    expect(
      usageRefsOfResource({ projectId: "p", kind: "volume", hetznerId: "7" }),
    ).toEqual(["p:volume:7"]);
    expect(
      usageRefsOfResource({ projectId: "p", kind: "image", hetznerId: "9" }),
    ).toEqual(["p:image:9"]);
  });
});
