// Sets up backup storage for every app database, once: orders a Storage Box in the "backups" Hetzner project
// and pins its SSH host keys. Dokkr adds no database until this has run.
// Run on the Dokkr server: the box answers SSH only from inside Hetzner, and the host keys are read from there.
// Run: pnpm backups:setup [location] [box type]   (default: fsn1 bx11)
import { execFile } from "node:child_process";
import { promisify } from "node:util";

import { setUpBackupStorage } from "../../src/features/backup-boxes/server/backup-storage-setup";
import { defaultBackupBoxDeps } from "../../src/features/backup-boxes/server/service";
import { db, pool } from "../../src/platform/db";

const run = promisify(execFile);
const [location = "fsn1", boxType = "bx11"] = process.argv.slice(2);

// A new box needs a minute or two before its SSH answers.
async function scanHostKeys(host: string) {
  for (let attempt = 1; attempt <= 20; attempt++) {
    const { stdout } = await run("ssh-keyscan", [
      "-p",
      "23",
      "-T",
      "10",
      host,
    ]).catch(() => ({ stdout: "" }));
    if (stdout.trim() !== "") return stdout;
    console.log(`Waiting for ${host} to answer SSH (${attempt}/20)…`);
    await new Promise((resolve) => setTimeout(resolve, 15_000));
  }
  return "";
}

try {
  const result = await setUpBackupStorage(
    db,
    { location, boxType },
    { ...(await defaultBackupBoxDeps()), scanHostKeys },
  );
  if (result.ok) {
    console.log(
      result.created
        ? `Backup storage is ready: Storage Box ${result.box?.name ?? ""} (${result.box?.host ?? ""}). New databases are backed up.`
        : `Backup storage is ready already: ${result.box?.name ?? "a box"} has free accounts.`,
    );
  } else if (result.reason === "no_backups_project") {
    console.error(
      "No backups project. Create an empty Hetzner project for backups, then: pnpm hetzner:add-project backups --backups",
    );
    process.exitCode = 1;
  } else {
    console.error(
      `${result.host} gave no SSH host keys. Run this on a Hetzner server, then run it again: it reuses the box.`,
    );
    process.exitCode = 1;
  }
} finally {
  await pool.end();
}
