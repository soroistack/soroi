import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  TEST_HOST_KEY,
  useBackupBoxProject,
} from "~/features/backup-boxes/server/backup-box-test-project";
import { useEdgeTestWorkspace } from "~/features/load-balancers/server/edge-test-workspace";
import { createEncryption } from "~/platform/encryption";

const databaseUrl = process.env.TEST_DATABASE_URL;
const box = createEncryption([`v1:${Buffer.alloc(32, 9).toString("base64")}`]);
const DAY = 86_400_000;

describe.skipIf(!databaseUrl)("backup boxes (database)", () => {
  const t = useEdgeTestWorkspace(databaseUrl);
  const p = useBackupBoxProject(t, box);

  async function service() {
    return import("~/features/backup-boxes/server/service");
  }

  async function schema() {
    return import("~/features/backup-boxes/server/schema");
  }

  async function boxRow(id: string) {
    const { db, drizzle } = t.get();
    const { BackupBox } = await schema();
    const [row] = await db
      .select()
      .from(BackupBox)
      .where(drizzle.eq(BackupBox.id, id));
    return row;
  }

  async function setAccepting(id: string, acceptsAccounts: boolean) {
    const { db, drizzle } = t.get();
    const { BackupBox } = await schema();
    await db
      .update(BackupBox)
      .set({ acceptsAccounts })
      .where(drizzle.eq(BackupBox.id, id));
  }

  function fakeSubaccount(id: number) {
    return t.state.fake.state.storageBoxSubaccounts.find(
      (entry) => entry.id === id,
    );
  }

  it("sets up backup storage once: orders a box in the backups project and pins its host keys", async () => {
    const { db, drizzle } = t.get();
    const { BackupBox } = await schema();
    const { setUpBackupStorage } =
      await import("~/features/backup-boxes/server/backup-storage-setup");
    // Other tests leave boxes open. Close them, so the setup has to order one.
    const open = await db
      .select({ id: BackupBox.id })
      .from(BackupBox)
      .where(drizzle.eq(BackupBox.acceptsAccounts, true));
    for (const row of open) await setAccepting(row.id, false);
    const scanned: string[] = [];
    const deps = {
      ...p.deps(),
      scanHostKeys: (host: string) => {
        scanned.push(host);
        return Promise.resolve(`[${host}]:23 ${TEST_HOST_KEY}`);
      },
    };
    const input = {
      location: "fsn1",
      boxType: "bx11",
      projectId: p.state.projectId,
    };
    try {
      const first = await t.clock.runUntil(setUpBackupStorage(db, input, deps));
      expect(first).toMatchObject({
        ok: true,
        created: true,
        box: {
          name: "dokkr-backups-fsn1",
          hostKeys: [TEST_HOST_KEY],
          acceptsAccounts: true,
          snapshotPlanEnabled: true,
        },
      });
      if (!first.ok || !first.box) throw new Error("No box.");
      expect(scanned).toEqual([first.box.host]);

      const again = await setUpBackupStorage(db, input, deps);
      expect(again).toMatchObject({ ok: true, created: false });
      expect(scanned).toHaveLength(1);
      await setAccepting(first.box.id, false);
    } finally {
      for (const row of open) await setAccepting(row.id, true);
    }
  });

  it("registers a box: host keys pinned, daily snapshots on, slots from the box type", async () => {
    const row = await p.addBox("pg-register");
    expect(row).toMatchObject({
      hostKeys: [TEST_HOST_KEY],
      subaccountLimit: 100,
      subaccountCount: 0,
      snapshotPlanEnabled: true,
      acceptsAccounts: true,
    });
    expect(row.host).toMatch(/^u\d+\.your-storagebox\.de$/);
    const fakeBox = t.state.fake.state.storageBoxes.find(
      (entry) => entry.id === row.hetznerId,
    );
    expect(fakeBox?.snapshot_plan).toMatchObject({
      max_snapshots: 7,
      hour: 3,
      minute: 30,
    });

    // A box goes in once, and only into a backups project.
    const { registerBackupBox } = await service();
    expect(
      await registerBackupBox(
        t.get().db,
        {
          projectId: p.state.projectId,
          hetznerId: row.hetznerId,
          hostKeys: TEST_HOST_KEY,
        },
        p.deps(),
      ),
    ).toMatchObject({ ok: false, message: /already uses/ });
    expect(
      await registerBackupBox(
        t.get().db,
        {
          projectId: t.state.projectId,
          hetznerId: row.hetznerId,
          hostKeys: TEST_HOST_KEY,
        },
        p.deps(),
      ),
    ).toMatchObject({ ok: false, message: /purpose Backups/ });
    await setAccepting(row.id, false);
  });

  it("gives each server its own SSH-only sub-account in the least-full box, once", async () => {
    const { db } = t.get();
    const { ensureBackupAccount, findBackupAccount, backupTargetOf } =
      await service();
    const busy = await p.addBox("pg-busy");
    const quiet = await p.addBox("pg-quiet");
    const { drizzle } = t.get();
    const { BackupBox } = await schema();
    await db
      .update(BackupBox)
      .set({ subaccountCount: 40 })
      .where(drizzle.eq(BackupBox.id, busy.id));

    const appServerId = randomUUID();
    const workspaceId = randomUUID();
    const account = await ensureBackupAccount(
      db,
      { appServerId, workspaceId, location: "fsn1" },
      p.deps(),
    );
    if (!account) throw new Error("No account.");
    expect(account.boxId).toBe(quiet.id);
    expect(account.homeDirectory).toBe(`orbit-pg/${appServerId}`);
    expect((await boxRow(quiet.id))?.subaccountCount).toBe(1);

    const sub = fakeSubaccount(account.hetznerSubaccountId);
    expect(sub).toMatchObject({
      home_directory: `orbit-pg/${appServerId}`,
      username: account.username,
      server: account.host,
      access_settings: {
        ssh_enabled: true,
        samba_enabled: false,
        webdav_enabled: false,
        reachable_externally: false,
        readonly: false,
      },
    });
    // Dokkr keeps the password only encrypted, and it is the one Hetzner got.
    const password =
      t.state.fake.state.storageBoxSubaccountPasswords[
        account.hetznerSubaccountId
      ];
    expect(account.encryptedPassword).not.toContain(password ?? "-");
    const target = await backupTargetOf(db, account.id, box);
    expect(target).toEqual({
      host: account.host,
      port: 23,
      user: account.username,
      password,
      hostKeys: [TEST_HOST_KEY],
      credentialVersion: 1,
    });

    // Asking again changes nothing.
    const again = await ensureBackupAccount(
      db,
      { appServerId, workspaceId, location: "fsn1" },
      p.deps(),
    );
    expect(again?.id).toBe(account.id);
    expect((await boxRow(quiet.id))?.subaccountCount).toBe(1);
    expect((await findBackupAccount(db, appServerId))?.id).toBe(account.id);
    await setAccepting(busy.id, false);
    await setAccepting(quiet.id, false);
  });

  it("returns no account when every box is full, closed or without host keys", async () => {
    const { db, drizzle } = t.get();
    const { ensureBackupAccount, hasBackupCapacity } = await service();
    const { BackupBox } = await schema();
    const full = await p.addBox("pg-full");
    await db
      .update(BackupBox)
      .set({ subaccountCount: 100 })
      .where(drizzle.eq(BackupBox.id, full.id));
    const keyless = await p.addBox("pg-keyless");
    await db
      .update(BackupBox)
      .set({ hostKeys: [] })
      .where(drizzle.eq(BackupBox.id, keyless.id));

    expect(await hasBackupCapacity(db)).toBe(false);
    const before = t.state.fake.state.storageBoxSubaccounts.length;
    expect(
      await ensureBackupAccount(
        db,
        {
          appServerId: randomUUID(),
          workspaceId: randomUUID(),
          location: null,
        },
        p.deps(),
      ),
    ).toBeNull();
    expect(t.state.fake.state.storageBoxSubaccounts).toHaveLength(before);
    await setAccepting(full.id, false);
    await setAccepting(keyless.id, false);
  });

  it("takes over a sub-account a crashed attempt left behind, with a new password", async () => {
    const { db } = t.get();
    const { ensureBackupAccount } = await service();
    const row = await p.addBox("pg-leftover");
    const appServerId = randomUUID();
    const { boxes } = t.get();
    const left = await boxes.createSubaccount(row.hetznerId, {
      homeDirectory: `orbit-pg/${appServerId}`,
      password: "Leftover-Passw0rd-123",
      access: {
        reachableExternally: false,
        samba: false,
        ssh: true,
        webdav: false,
        readonly: false,
      },
    });
    const account = await ensureBackupAccount(
      db,
      { appServerId, workspaceId: randomUUID(), location: "fsn1" },
      p.deps(),
    );
    expect(account?.hetznerSubaccountId).toBe(left.subaccountId);
    expect(
      t.state.fake.state.storageBoxSubaccountPasswords[left.subaccountId],
    ).not.toBe("Leftover-Passw0rd-123");
    await setAccepting(row.id, false);
  });

  it("rotates: new password at Hetzner, new key version, old password gone", async () => {
    const { db } = t.get();
    const { ensureBackupAccount, rotateBackupAccount, backupTargetOf } =
      await service();
    const row = await p.addBox("pg-rotate");
    const account = await ensureBackupAccount(
      db,
      {
        appServerId: randomUUID(),
        workspaceId: randomUUID(),
        location: "fsn1",
      },
      p.deps(),
    );
    if (!account) throw new Error("No account.");
    const before = await backupTargetOf(db, account.id, box);
    const rotated = await rotateBackupAccount(db, account.id, p.deps());
    expect(rotated.credentialVersion).toBe(2);
    expect(rotated.rotatedAt).not.toBeNull();
    const after = await backupTargetOf(db, account.id, box);
    expect(after?.password).not.toBe(before?.password);
    expect(after?.password).toBe(
      t.state.fake.state.storageBoxSubaccountPasswords[
        account.hetznerSubaccountId
      ],
    );
    expect(after?.credentialVersion).toBe(2);
    await setAccepting(row.id, false);
  });

  it("purges a deleted server's sub-account only after the backup retention", async () => {
    const { db, drizzle, cloud, AuditEvent } = t.get();
    const { ensureBackupAccount, runBackupAccountPurge, foldersToClean } =
      await service();
    const { BackupAccount } = await schema();
    const { registerAppServer } =
      await import("~/features/apps/server/app-servers");
    const row = await p.addBox("pg-purge");
    const member = await t.createMember();
    const server = await t.createServer(member, "apps-purge");
    const profile = await registerAppServer(db, {
      workspaceId: member.workspace.id,
      serverResourceId: server.id,
      bootstrapTokenHash: `hash-${randomUUID()}`,
      now: new Date(),
    });
    const account = await ensureBackupAccount(
      db,
      {
        appServerId: profile.id,
        workspaceId: member.workspace.id,
        location: "fsn1",
      },
      p.deps(),
    );
    if (!account) throw new Error("No account.");
    const subId = account.hetznerSubaccountId;

    // While the server lives nothing happens.
    await runBackupAccountPurge(db, p.deps());
    const [alive] = await db
      .select()
      .from(BackupAccount)
      .where(drizzle.eq(BackupAccount.id, account.id));
    expect(alive?.purgeAfter).toBeNull();

    await cloud.markGone(db, server.id);
    const goneAt = Date.now();
    const first = await runBackupAccountPurge(db, p.deps());
    expect(first.purged).toBe(0);
    const [scheduled] = await db
      .select()
      .from(BackupAccount)
      .where(drizzle.eq(BackupAccount.id, account.id));
    const purgeAfter = scheduled?.purgeAfter?.getTime() ?? 0;
    expect(purgeAfter).toBeGreaterThanOrEqual(goneAt + 14 * DAY - 60_000);
    expect(purgeAfter).toBeLessThanOrEqual(goneAt + 14 * DAY + 60_000);
    expect(fakeSubaccount(subId)).toBeDefined();
    expect((await boxRow(row.id))?.subaccountCount).toBe(1);

    const later = () => new Date(goneAt + 15 * DAY);
    const second = await runBackupAccountPurge(db, p.deps(later));
    expect(second.purged).toBeGreaterThanOrEqual(1);
    expect(fakeSubaccount(subId)).toBeUndefined();
    const [purged] = await db
      .select()
      .from(BackupAccount)
      .where(drizzle.eq(BackupAccount.id, account.id));
    expect(purged).toMatchObject({
      status: "deleted",
      encryptedPassword: null,
    });
    expect((await boxRow(row.id))?.subaccountCount).toBe(0);
    expect(await foldersToClean(db, [row.id])).toEqual([
      expect.objectContaining({ homeDirectory: `orbit-pg/${profile.id}` }),
    ]);
    const events = await db
      .select()
      .from(AuditEvent)
      .where(drizzle.eq(AuditEvent.subjectId, row.id));
    expect(events.map((event) => event.type)).toContain(
      "backup_account.purged",
    );
    expect(JSON.stringify(events)).not.toMatch(/password/i);

    // Running again finds nothing new and does not fail on the deleted sub-account.
    expect((await runBackupAccountPurge(db, p.deps(later))).purged).toBe(0);
    await setAccepting(row.id, false);
  });
});
