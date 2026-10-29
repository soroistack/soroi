import { describe, expect, it } from "vitest";
import {
  fromHetznerName,
  toHetznerName,
  workspaceLabels,
  workspaceTag,
} from "~/features/cloud-resources/server/resource-naming";

const workspaceA = "3f9a1c2e-0000-4000-8000-000000000001";
const workspaceB = "7b2d4e6f-0000-4000-8000-000000000002";

describe("resource naming", () => {
  it("derives a short stable tag from the workspace ID", () => {
    expect(workspaceTag(workspaceA)).toBe("w3f9a1c");
    expect(workspaceTag(workspaceA)).toBe(workspaceTag(workspaceA));
    expect(workspaceTag(workspaceA.toUpperCase())).toBe("w3f9a1c");
    expect(workspaceTag(workspaceB)).not.toBe(workspaceTag(workspaceA));
  });

  it.each(["web-1", "laptop", "my key", "w3f9a1c-nested", "-", "a".repeat(55)])(
    "round-trips %j",
    (name) => {
      const hetznerName = toHetznerName(workspaceA, name);
      expect(hetznerName.startsWith("w3f9a1c-")).toBe(true);
      expect(fromHetznerName(workspaceA, hetznerName)).toBe(name);
    },
  );

  it("keeps names under 64 characters for the longest display name", () => {
    expect(
      toHetznerName(workspaceA, "a".repeat(55)).length,
    ).toBeLessThanOrEqual(63);
  });

  it("leaves names without this workspace's prefix alone", () => {
    expect(fromHetznerName(workspaceA, "example.com")).toBe("example.com");
    const other = toHetznerName(workspaceB, "web-1");
    expect(fromHetznerName(workspaceA, other)).toBe(other);
  });

  it("labels resources with the workspace and the managed flag", () => {
    expect(workspaceLabels(workspaceA)).toEqual({
      "orbit.workspace": workspaceA,
      "orbit.managed": "true",
    });
  });
});
