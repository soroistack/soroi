import { describe, expect, it } from "vitest";
import {
  securityFileChanges,
  sshLoginReason,
} from "~/features/apps/server/host-security";
import { AGENT_BINARY_PATH } from "~/features/databases/engines/postgres/cloud-init";

describe("host security", () => {
  it("reports a login only for a new key, a new address or no key", () => {
    const home = { key: "RSA SHA256:me", from: "203.0.113.7" };
    const release = {
      key: "ED25519 SHA256:ObMaOQe+PgThB3wAd60bZW6xLhW+WmYIcreKpgVI5SQ",
      from: "198.51.100.1",
    };
    expect(sshLoginReason(home, [])).toBe("with a new key");
    expect(sshLoginReason(home, [release, home])).toBeNull();
    expect(sshLoginReason({ ...home, from: "198.51.100.9" }, [home])).toBe(
      "from a new IP",
    );
    expect(
      sshLoginReason({ ...release, from: "198.51.100.2" }, [release]),
    ).toBeNull();
    expect(sshLoginReason({ key: null, from: home.from }, [home])).toBe(
      "without a key",
    );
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
