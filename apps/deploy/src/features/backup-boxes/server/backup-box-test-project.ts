import { randomUUID } from "node:crypto";
import type { BackupBoxDeps } from "~/features/backup-boxes/server/service";
import type { ProjectProviderFactory } from "~/features/cloud-resources/server/project-providers";
import type { SecretBox } from "~/features/databases/server/agent-commands";
import type { useEdgeTestWorkspace } from "~/features/load-balancers/server/edge-test-workspace";
import { afterAll, beforeAll } from "vitest";

export const TEST_HOST_KEY =
  "ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIOrbitTestHostKey0123456789abcdefghijk";

// For database tests: an Orbit "backups" project whose Storage Boxes live in the edge workspace's
// fake Hetzner. Call after useEdgeTestWorkspace. Deletes its boxes and accounts afterwards.
export function useBackupBoxProject(
  t: ReturnType<typeof useEdgeTestWorkspace>,
  box: SecretBox,
) {
  const state = { projectId: "" };
  const providers: ProjectProviderFactory = (db, projectId, priority) =>
    t
      .get()
      .cloudDeps.providers(
        db,
        projectId === state.projectId ? t.state.projectId : projectId,
        priority,
      );

  function deps(now: () => Date = () => new Date()): BackupBoxDeps {
    return { providers, box, clock: t.clock, now };
  }

  // A Storage Box in the fake, registered as a backup box with host keys.
  async function addBox(
    name: string,
    options: { hostKeys?: string; location?: string } = {},
  ) {
    const { db, boxes } = t.get();
    const created = await boxes.createStorageBox({
      name,
      type: "bx11",
      location: options.location ?? "fsn1",
      password: "Orbit-Test-Passw0rd!",
      access: {
        reachableExternally: false,
        samba: false,
        ssh: true,
        webdav: false,
        zfs: false,
      },
    });
    await t.clock.runUntil(
      boxes.waitForStorageBoxAction(created.action.id, { clock: t.clock }),
    );
    const service = await import("~/features/backup-boxes/server/service");
    const result = await service.registerBackupBox(
      db,
      {
        projectId: state.projectId,
        hetznerId: created.storageBox.id,
        hostKeys: options.hostKeys ?? `[u.example]:23 ${TEST_HOST_KEY}`,
      },
      deps(),
    );
    if (!result.ok) throw new Error(`Register failed: ${result.reason}`);
    return result.box;
  }

  beforeAll(async () => {
    const { db, HetznerProject } = t.get();
    const [project] = await db
      .insert(HetznerProject)
      .values({
        name: `pgbox-test-${randomUUID().slice(0, 8)}`,
        purpose: "backups",
        encryptedToken: "v1:x:y:z",
        acceptsWorkspaces: false,
      })
      .returning();
    if (!project) throw new Error("No backups project row.");
    state.projectId = project.id;
  });

  afterAll(async () => {
    const { db, drizzle, HetznerProject } = t.get();
    const { BackupAccount, BackupBox } =
      await import("~/features/backup-boxes/server/schema");
    const boxIds = (
      await db
        .select({ id: BackupBox.id })
        .from(BackupBox)
        .where(drizzle.eq(BackupBox.hetznerProjectId, state.projectId))
    ).map((row) => row.id);
    if (boxIds.length > 0) {
      await db
        .delete(BackupAccount)
        .where(drizzle.inArray(BackupAccount.boxId, boxIds));
      await db.delete(BackupBox).where(drizzle.inArray(BackupBox.id, boxIds));
    }
    await db
      .delete(HetznerProject)
      .where(drizzle.eq(HetznerProject.id, state.projectId));
  });

  return { state, providers, deps, addBox };
}
