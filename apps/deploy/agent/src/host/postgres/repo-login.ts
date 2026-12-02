import type { PostgresBackupRepo } from "~/features/apps/host-protocol";
import {
  HOST_PATHS,
  POSTGRES_UID,
  renderKnownHosts,
  repoLoginFiles,
} from "~/features/app-databases/engine/shared-postgres";

import type { HostContext } from "../host-context";
import type { PgCtx } from "./postgres-exec";
import { runChecked } from "../../run-process";
import { writeOwned } from "./postgres-exec";

// ssh runs this agent binary as SSH_ASKPASS. The password reaches it through a root-only file,
// so it is never in argv or the environment.
export const SSH_ASKPASS_FILE_ENV = "DOKKR_SSH_ASKPASS_FILE";
const PASSWORD_FILE = `${HOST_PATHS.root}/repo-password`;
const SFTP_TIMEOUT_MS = 2 * 60 * 1000;

export async function sshAskpassAnswer(
  prompt: string,
  env: Record<string, string | undefined>,
  read: (path: string) => Promise<string>,
) {
  const file = env[SSH_ASKPASS_FILE_ENV];
  if (file !== PASSWORD_FILE) return null;
  if (!/password/i.test(prompt)) return "";
  return (await read(file)).trim();
}

function loginMarker(backup: PostgresBackupRepo) {
  return `${backup.credentialVersion} ${backup.user}@${backup.host}:${backup.port}`;
}

// Strict host key checking against our own file only. No agent, no config file, no other identities.
function sshOptions(backup: PostgresBackupRepo, knownHosts: string) {
  return [
    "-P",
    String(backup.port),
    "-F",
    "/dev/null",
    "-o",
    "StrictHostKeyChecking=yes",
    "-o",
    `UserKnownHostsFile=${knownHosts}`,
    "-o",
    "GlobalKnownHostsFile=/dev/null",
    "-o",
    "ConnectTimeout=30",
  ];
}

// Gives pgBackRest a key login to the server's Storage Box sub-account. pgBackRest supports keys only,
// and the Storage Box API cannot install one, so the agent makes the key pair here and uploads the
// public key once with the sub-account password. A new credentialVersion replaces the key.
export async function ensureRepoLogin(
  ctx: PgCtx & Pick<HostContext, "askpassPath">,
  backup: PostgresBackupRepo,
) {
  const files = repoLoginFiles("host");
  await writeOwned(
    ctx,
    files.knownHosts,
    renderKnownHosts(backup.host, backup.port, backup.hostKeys),
  );
  const marker = loginMarker(backup);
  const current = (await ctx.files.read(files.state))?.trim();
  if (current === marker && (await ctx.files.read(files.publicKey)) !== null) {
    return;
  }
  ctx.log("Installing a new key for the backup storage");
  await ctx.files.remove(files.privateKey);
  await ctx.files.remove(files.publicKey);
  // RSA in PEM format, as the pgBackRest guide uses: every libssh2 build reads it.
  await runChecked(ctx.run, "ssh-keygen", [
    "-q",
    "-t",
    "rsa",
    "-b",
    "4096",
    "-m",
    "PEM",
    "-N",
    "",
    "-C",
    `dokkr-postgres ${backup.user}`,
    "-f",
    files.privateKey,
  ]);
  for (const path of [files.privateKey, files.publicKey]) {
    await runChecked(ctx.run, "chmod", ["0600", path]);
    await runChecked(ctx.run, "chown", [
      `${POSTGRES_UID}:${POSTGRES_UID}`,
      path,
    ]);
  }

  const target = `${backup.user}@${backup.host}`;
  const options = sshOptions(backup, files.knownHosts);
  await ctx.files.write(PASSWORD_FILE, backup.password, 0o600);
  try {
    // Replaces authorized_keys, so an older key of this server stops working.
    await runChecked(
      ctx.run,
      "sftp",
      [
        ...options,
        "-o",
        "PubkeyAuthentication=no",
        "-o",
        "PreferredAuthentications=keyboard-interactive,password",
        "-o",
        "NumberOfPasswordPrompts=1",
        target,
      ],
      {
        input: `-mkdir .ssh\nput ${files.publicKey} .ssh/authorized_keys\nchmod 600 .ssh/authorized_keys\n`,
        env: {
          SSH_ASKPASS: ctx.askpassPath,
          SSH_ASKPASS_REQUIRE: "force",
          [SSH_ASKPASS_FILE_ENV]: PASSWORD_FILE,
        },
        redact: [backup.password],
        timeoutMs: SFTP_TIMEOUT_MS,
      },
    );
  } finally {
    await ctx.files.remove(PASSWORD_FILE);
  }

  const check = await ctx.run(
    "sftp",
    [
      "-b",
      "-",
      ...options,
      "-i",
      files.privateKey,
      "-o",
      "IdentitiesOnly=yes",
      "-o",
      "PasswordAuthentication=no",
      "-o",
      "KbdInteractiveAuthentication=no",
      target,
    ],
    { input: "ls .ssh\n", timeoutMs: SFTP_TIMEOUT_MS },
  );
  if (check.code !== 0) {
    throw new Error(
      "The backup storage did not accept the new key. Soroi Deploy retries with the next setup.",
    );
  }
  await ctx.files.write(files.state, `${marker}\n`, 0o600);
}

// The server has no backup storage any more: drop the login with the config.
export async function removeRepoLogin(ctx: PgCtx) {
  const files = repoLoginFiles("host");
  for (const path of Object.values(files)) await ctx.files.remove(path);
}
