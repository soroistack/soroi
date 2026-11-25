import type {
  HostCommand,
  HostCommandOutput,
} from "~/features/apps/host-protocol";
import { POSTGRES_CONTAINER } from "~/features/app-databases/engine/shared-postgres";

import type { HostContext } from "../host-context";
import { redactText, runChecked } from "../../run-process";

type DumpCtx = Pick<HostContext, "run" | "files" | "makeTempDir" | "putFile">;
type UploadCommand = Extract<HostCommand, { type: "uploadPostgresDumps" }>;

const DUMP_TIMEOUT_MS = 2 * 60 * 60 * 1000;

const GPG_ARGS = [
  "--batch",
  "--yes",
  "--quiet",
  "--pinentry-mode",
  "loopback",
  "--passphrase-fd",
  "0",
];

// AES256 with a passphrase. The passphrase goes through stdin, never argv.
export async function encryptFile(
  ctx: Pick<HostContext, "run">,
  input: { plain: string; sealed: string; passphrase: string },
) {
  await runChecked(
    ctx.run,
    "gpg",
    [
      ...GPG_ARGS,
      "--symmetric",
      "--cipher-algo",
      "AES256",
      "--output",
      input.sealed,
      input.plain,
    ],
    {
      input: `${input.passphrase}\n`,
      redact: [input.passphrase],
      timeoutMs: DUMP_TIMEOUT_MS,
    },
  );
}

export async function decryptFile(
  ctx: Pick<HostContext, "run">,
  input: { sealed: string; plain: string; passphrase: string },
) {
  await runChecked(
    ctx.run,
    "gpg",
    [...GPG_ARGS, "--decrypt", "--output", input.plain, input.sealed],
    {
      input: `${input.passphrase}\n`,
      redact: [input.passphrase],
      timeoutMs: DUMP_TIMEOUT_MS,
    },
  );
}

// One database: pg_dump inside the container, copy it out, encrypt it with gpg, PUT it.
// The plain dump never leaves the server, and every copy is deleted afterwards.
async function dumpOne(
  ctx: DumpCtx,
  dir: string,
  dump: UploadCommand["dumps"][number],
  passphrase: string,
) {
  const inner = `/tmp/dokkr-dump-${dump.database}.dump`;
  const plain = `${dir}/${dump.database}.dump`;
  const sealed = `${plain}.gpg`;
  try {
    await runChecked(
      ctx.run,
      "docker",
      [
        "exec",
        "--user",
        "postgres",
        POSTGRES_CONTAINER,
        "pg_dump",
        "--format=custom",
        "--file",
        inner,
        "--dbname",
        dump.database,
      ],
      { timeoutMs: DUMP_TIMEOUT_MS },
    );
    await runChecked(ctx.run, "docker", [
      "cp",
      `${POSTGRES_CONTAINER}:${inner}`,
      plain,
    ]);
    await encryptFile(ctx, { plain, sealed, passphrase });
    const uploaded = await ctx.putFile(dump.url, sealed);
    if (
      uploaded.status === null ||
      uploaded.status < 200 ||
      uploaded.status >= 300
    ) {
      throw new Error(
        uploaded.status === null
          ? "The upload could not connect."
          : `The upload answered ${uploaded.status}.`,
      );
    }
    return { sizeBytes: uploaded.sizeBytes };
  } finally {
    await ctx.run("docker", ["exec", POSTGRES_CONTAINER, "rm", "-f", inner]);
    await ctx.files.remove(plain);
    await ctx.files.remove(sealed);
  }
}

// Each database gets its own result, so one failure does not stop the others.
export async function uploadPostgresDumps(
  ctx: DumpCtx,
  command: UploadCommand,
): Promise<HostCommandOutput> {
  const dir = await ctx.makeTempDir();
  const secrets = [
    command.passphrase,
    ...command.dumps.map((dump) => dump.url),
  ];
  const dumps: Extract<HostCommandOutput, { kind: "postgresDumps" }>["dumps"] =
    [];
  try {
    for (const dump of command.dumps) {
      try {
        const { sizeBytes } = await dumpOne(ctx, dir, dump, command.passphrase);
        dumps.push({
          database: dump.database,
          ok: true,
          sizeBytes,
          error: null,
        });
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        dumps.push({
          database: dump.database,
          ok: false,
          sizeBytes: 0,
          error: redactText(message, secrets).slice(0, 500),
        });
      }
    }
  } finally {
    await ctx.files.remove(dir);
  }
  return { kind: "postgresDumps", dumps };
}
