import { describe, expect, it } from "vitest";
import {
  OPERATOR_PERMISSIONS,
  permissionMapOf,
  roleCan,
} from "~/features/admin/permissions";

describe("operator permissions", () => {
  it("grants every permission to the operator role", () => {
    for (const permission of OPERATOR_PERMISSIONS) {
      expect(roleCan("operator", permission)).toBe(true);
    }
  });

  it("grants nothing without a role", () => {
    for (const permission of OPERATOR_PERMISSIONS) {
      expect(roleCan(null, permission)).toBe(false);
    }
  });

  it("maps every permission to a boolean and nothing else", () => {
    const map = permissionMapOf(null);
    expect(Object.keys(map).sort()).toEqual([...OPERATOR_PERMISSIONS].sort());
    expect(Object.values(map).every((value) => value === false)).toBe(true);
    expect(permissionMapOf("operator")["projects.manage"]).toBe(true);
  });
});
