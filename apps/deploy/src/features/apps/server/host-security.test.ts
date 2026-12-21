import { describe, expect, it } from "vitest";
import { securityFileChanges } from "~/features/apps/server/host-security";
import { AGENT_BINARY_PATH } from "~/features/databases/engines/postgres/cloud-init";

describe("host security", () => {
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
