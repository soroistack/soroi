import { describe, expect, it } from "vitest";
import {
  isServerAddress,
  securityFileChanges,
} from "~/features/apps/server/host-security";
import { AGENT_BINARY_PATH } from "~/features/databases/engines/postgres/cloud-init";

describe("host security", () => {
  const server = { ipv4: "203.0.113.10", ipv6: "2a01:4f8:c0c:1234::/64" };

  it("accepts the server's IPv4 and any address in its IPv6 /64", () => {
    expect(isServerAddress("203.0.113.10", server)).toBe(true);
    expect(isServerAddress("::ffff:203.0.113.10", server)).toBe(true);
    expect(isServerAddress("2a01:4f8:c0c:1234::1", server)).toBe(true);
    expect(isServerAddress("2a01:4f8:c0c:1234:5:6:7:8", server)).toBe(true);
    expect(isServerAddress("203.0.113.11", server)).toBe(false);
    expect(isServerAddress("2a01:4f8:c0c:1235::1", server)).toBe(false);
    expect(
      isServerAddress("2a01:4f8:c0c:1234::1", { ...server, ipv6: null }),
    ).toBe(false);
  });

  it("reports changed and new files, but not the first report or a self-update", () => {
    const keys = "/root/.ssh/authorized_keys";
    const before = { [keys]: "a", [AGENT_BINARY_PATH]: "old" };
    expect(securityFileChanges(null, before, null)).toBeNull();
    expect(
      securityFileChanges(
        before,
        { [keys]: "a", [AGENT_BINARY_PATH]: "new" },
        "new",
      ),
    ).toBeNull();
    expect(
      securityFileChanges(
        before,
        {
          [keys]: "b",
          [AGENT_BINARY_PATH]: "evil",
          "/home/x/.ssh/authorized_keys": "c",
        },
        "new",
      ),
    ).toEqual({
      changed: [keys, AGENT_BINARY_PATH],
      added: ["/home/x/.ssh/authorized_keys"],
    });
  });
});
