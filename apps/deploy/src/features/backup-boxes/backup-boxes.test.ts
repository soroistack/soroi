import { describe, expect, it } from "vitest";
import {
  backupHomeDirectory,
  canTakeAccount,
  MAX_SUBACCOUNTS_PER_BOX,
  parseHostKeys,
  pickBackupBox,
} from "~/features/backup-boxes/backup-boxes";

const TB = 1024 ** 4;
const ED25519 =
  "ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIOrbitTestHostKey0123456789abcdefghijk";
const RSA = "ssh-rsa AAAAB3NzaC1yc2EAAAADAQABAAABAQC0rbit+Test/Key==";

function box(
  id: string,
  overrides: Partial<Parameters<typeof canTakeAccount>[0]> = {},
) {
  return {
    id,
    location: "fsn1",
    subaccountCount: 0,
    subaccountLimit: MAX_SUBACCOUNTS_PER_BOX,
    usedBytes: 0,
    capacityBytes: TB,
    acceptsAccounts: true,
    hostKeyCount: 1,
    ...overrides,
  };
}

describe("pickBackupBox", () => {
  it("takes the least-full box with a free slot", () => {
    const picked = pickBackupBox(
      [
        box("a", { subaccountCount: 60 }),
        box("b", { subaccountCount: 10 }),
        box("c", { subaccountCount: 30 }),
      ],
      "fsn1",
    );
    expect(picked?.id).toBe("b");
  });

  it("counts a full disk as full, even with free slots", () => {
    const picked = pickBackupBox(
      [
        box("a", { subaccountCount: 5, usedBytes: 0.8 * TB }),
        box("b", { subaccountCount: 40 }),
      ],
      "fsn1",
    );
    expect(picked?.id).toBe("b");
  });

  it("skips full, closed and keyless boxes, and returns null when none is left", () => {
    const boxes = [
      box("full", { subaccountCount: 100 }),
      box("disk", { usedBytes: 0.9 * TB }),
      box("closed", { acceptsAccounts: false }),
      box("keyless", { hostKeyCount: 0 }),
      // A box type with fewer slots than the Hetzner maximum.
      box("small", { subaccountLimit: 10, subaccountCount: 10 }),
    ];
    expect(pickBackupBox(boxes, "fsn1")).toBeNull();
    expect(canTakeAccount(box("x", { subaccountCount: 99 }))).toBe(true);
    expect(
      canTakeAccount(box("x", { subaccountLimit: 200, subaccountCount: 100 })),
    ).toBe(false);
  });

  it("breaks ties with the server's location", () => {
    const picked = pickBackupBox(
      [box("a", { location: "hel1" }), box("b", { location: "fsn1" })],
      "fsn1",
    );
    expect(picked?.id).toBe("b");
    expect(
      pickBackupBox(
        [box("b", { location: "fsn1" }), box("a", { location: "hel1" })],
        "hel1",
      )?.id,
    ).toBe("a");
  });
});

describe("parseHostKeys", () => {
  it("reads ssh-keyscan output: host names and comments go, duplicates collapse", () => {
    const parsed = parseHostKeys(
      [
        "# u123456.your-storagebox.de:23 SSH-2.0-OpenSSH",
        `[u123456.your-storagebox.de]:23 ${ED25519}`,
        `u123456.your-storagebox.de ${RSA}`,
        "",
        ED25519,
      ].join("\n"),
    );
    expect(parsed).toEqual({ ok: true, keys: [ED25519, RSA] });
  });

  it("refuses lines that are not host keys, and an empty paste", () => {
    expect(parseHostKeys("ssh-dss AAAAB3NzaC1kc3M=")).toMatchObject({
      ok: false,
    });
    expect(parseHostKeys(`${ED25519} extra;rm -rf`)).toEqual({
      ok: true,
      keys: [ED25519],
    });
    expect(parseHostKeys("ssh-ed25519 AAAA$(id)")).toMatchObject({
      ok: false,
    });
    expect(parseHostKeys("\n# nothing\n")).toEqual({ ok: false, line: "" });
  });
});

describe("backupHomeDirectory", () => {
  it("puts each server in its own folder and refuses anything but an ID", () => {
    expect(backupHomeDirectory("0b5c6f1e-1111-4222-8333-444455556666")).toBe(
      "orbit-pg/0b5c6f1e-1111-4222-8333-444455556666",
    );
    expect(() => backupHomeDirectory("../other")).toThrow();
  });
});
