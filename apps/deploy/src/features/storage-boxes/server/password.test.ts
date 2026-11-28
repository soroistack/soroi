import { describe, expect, it } from "vitest";
import { generateStorageBoxPassword } from "~/features/storage-boxes/server/password";
import {
  createSubaccountInput,
  enableSnapshotPlanInput,
  formatBytes,
} from "~/features/storage-boxes/storage-boxes";

const storageBoxId = "7f1c3a9e-0d4b-4c55-9a0e-1b2c3d4e5f60";

describe("Storage Box passwords", () => {
  it("meet Hetzner's rules and differ each time", () => {
    const passwords = Array.from({ length: 50 }, () =>
      generateStorageBoxPassword(),
    );
    for (const password of passwords) {
      expect(password).toHaveLength(28);
      expect(password).toMatch(/[a-z]/);
      expect(password).toMatch(/[A-Z]/);
      expect(password).toMatch(/\d/);
      expect(password).toMatch(/[^a-zA-Z\d]/);
    }
    expect(new Set(passwords).size).toBe(passwords.length);
  });
});

describe("Storage Box inputs", () => {
  it("keeps sub-account homes inside the box", () => {
    const parse = (homeDirectory: string) =>
      createSubaccountInput.safeParse({ storageBoxId, homeDirectory }).success;
    expect(parse("backups/web-1")).toBe(true);
    expect(parse("/etc")).toBe(false);
    expect(parse("backups/../other")).toBe(false);
    expect(parse("my folder")).toBe(false);
  });

  it("takes a weekday or a day of month, not both", () => {
    const base = { storageBoxId, maxSnapshots: 7, hour: 3, minute: 0 };
    expect(enableSnapshotPlanInput.safeParse(base).success).toBe(true);
    expect(
      enableSnapshotPlanInput.safeParse({
        ...base,
        dayOfWeek: 1,
        dayOfMonth: 1,
      }).success,
    ).toBe(false);
  });

  it("formats sizes", () => {
    expect(formatBytes(0)).toBe("0 B");
    expect(formatBytes(1024 ** 4)).toBe("1.0 TB");
    expect(formatBytes(1536 * 1024 ** 2)).toBe("1.5 GB");
  });
});
