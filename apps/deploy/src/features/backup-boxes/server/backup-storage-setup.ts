import type { BackupBoxDeps } from "~/features/backup-boxes/server/service";
import type { DbOrTx } from "~/platform/db";
import {
  createBackupBox,
  hasBackupCapacity,
  listBackupBoxes,
  listBackupBoxesOfProject,
  updateBackupBox,
} from "~/features/backup-boxes/server/service";

export interface BackupStorageSetupDeps extends BackupBoxDeps {
  // Returns `ssh-keyscan -p 23 <host>` output. It must run inside Hetzner: the box refuses SSH from outside.
  scanHostKeys: (host: string) => Promise<string>;
}

// Gives shared Postgres somewhere to back up to: a Storage Box in the "backups" project, with pinned host keys.
// Runs once (`pnpm backups:setup`). A second run changes nothing while a box has free accounts.
export async function setUpBackupStorage(
  db: DbOrTx,
  input: { location: string; boxType: string; projectId?: string },
  deps: BackupStorageSetupDeps,
) {
  if (await hasBackupCapacity(db)) {
    const boxes = await listBackupBoxes(db);
    const ready = boxes.find((row) => row.acceptsAccounts);
    return { ok: true as const, created: false, box: ready ?? null };
  }
  // Loaded on use: the project pool reads the env.
  const { listProjects } =
    await import("~/features/project-pool/server/service");
  const project = (await listProjects(db)).find(
    (row) =>
      row.purpose === "backups" &&
      (input.projectId === undefined || row.id === input.projectId),
  );
  if (!project)
    return { ok: false as const, reason: "no_backups_project" as const };

  // A box from an earlier run that stopped before its host keys were pinned.
  const unfinished = (await listBackupBoxesOfProject(db, project.id)).find(
    (row) => row.hostKeys.length === 0,
  );
  const box =
    unfinished ??
    (await (async () => {
      const created = await createBackupBox(
        db,
        {
          projectId: project.id,
          name: `dokkr-backups-${input.location}`,
          type: input.boxType,
          location: input.location,
        },
        deps,
      );
      if (!created.ok) {
        throw new Error(
          created.reason === "invalid"
            ? created.message
            : "The backups project is gone.",
        );
      }
      return created.box;
    })());

  const pinned = await updateBackupBox(db, {
    boxId: box.id,
    hostKeys: await deps.scanHostKeys(box.host),
    acceptsAccounts: true,
  });
  if (!pinned.ok) {
    return {
      ok: false as const,
      reason: "no_host_keys" as const,
      host: box.host,
    };
  }
  return {
    ok: true as const,
    created: unfinished === undefined,
    box: pinned.box,
  };
}
