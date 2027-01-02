import type {
  AgentCommand,
  CommandOutput,
} from "~/features/databases/agent-protocol";
import { BACKUP_PART_BYTES } from "~/features/databases/agent-protocol";

import type { AgentContext } from "./agent-context";
import { redactText, runChecked, tail } from "./run-process";

export const COPY_DIR = "/var/lib/dokkr-agent/copy";
const SEALED_PATH = `${COPY_DIR}/cluster.sql.gpg`;
const COPY_TIMEOUT_MS = 3 * 60 * 60 * 1000;
const RESTORE_TIMEOUT_MS = 12 * 60 * 60 * 1000;

const GPG_ARGS = [
  "--batch",
  "--yes",
  "--quiet",
  "--pinentry-mode",
  "loopback",
  "--passphrase-fd",
  "3",
];

type Copy = Pick<
  Extract<AgentCommand, { type: "backupNow" }>,
  "urls" | "passphrase"
>;

function asPostgres(program: string, args: string[]) {
  return {
    command: "runuser",
    args: ["-u", "postgres", "--", program, ...args],
  };
}

async function inCopyDir<T>(ctx: AgentContext, work: () => Promise<T>) {
  await ctx.files.remove(COPY_DIR);
  await runChecked(ctx.run, "install", ["-d", "-m", "0700", COPY_DIR]);
  try {
    return await work();
  } finally {
    await ctx.files.remove(COPY_DIR);
  }
}

export async function uploadCopy(
  ctx: AgentContext,
  copy: Copy,
): Promise<CommandOutput> {
  return inCopyDir(ctx, async () => {
    const { producer, consumer } = await ctx.runPipe(
      asPostgres("pg_dumpall", []),
      {
        command: "gpg",
        args: [
          ...GPG_ARGS,
          "--symmetric",
          "--cipher-algo",
          "AES256",
          "--output",
          SEALED_PATH,
        ],
        secretFd3: `${copy.passphrase}\n`,
      },
      { timeoutMs: COPY_TIMEOUT_MS },
    );
    if (producer.code !== 0) {
      throw new Error(`pg_dumpall failed: ${tail(producer.stderr)}`);
    }
    if (consumer.code !== 0) {
      throw new Error(`gpg failed: ${tail(consumer.stderr)}`);
    }
    const { stdout } = await runChecked(ctx.run, "stat", [
      "--format=%s",
      SEALED_PATH,
    ]);
    const sizeBytes = Number(stdout.trim());
    const urls = copy.urls.split("\n");
    const parts = Math.ceil(sizeBytes / BACKUP_PART_BYTES);
    if (parts > urls.length) {
      throw new Error("The database is too large for a nightly copy.");
    }
    for (const [index, url] of urls.slice(0, parts).entries()) {
      const start = index * BACKUP_PART_BYTES;
      const { status } = await ctx.putFile(url, SEALED_PATH, {
        start,
        end: Math.min(start + BACKUP_PART_BYTES, sizeBytes),
      });
      if (status === null || status < 200 || status >= 300) {
        throw new Error(
          status === null
            ? "The upload could not connect."
            : `The upload answered ${status}.`,
        );
      }
    }
    return { kind: "backup", sizeBytes, parts };
  });
}

const EXPECTED_ERROR = 'ERROR:  role "postgres" already exists';

export async function restoreCopy(ctx: AgentContext, copy: Copy) {
  await inCopyDir(ctx, async () => {
    for (const url of copy.urls.split("\n")) {
      await ctx.appendFromUrl(url, SEALED_PATH);
    }
    const { producer, consumer } = await ctx.runPipe(
      {
        command: "gpg",
        args: [...GPG_ARGS, "--decrypt", SEALED_PATH],
        secretFd3: `${copy.passphrase}\n`,
      },
      asPostgres("psql", ["-X", "-q", "-o", "/dev/null", "-d", "postgres"]),
      { timeoutMs: RESTORE_TIMEOUT_MS },
    );
    if (producer.code !== 0) {
      throw new Error(`gpg failed: ${tail(producer.stderr)}`);
    }
    const errors = consumer.stderr
      .split("\n")
      .filter((line) => /(ERROR|FATAL|PANIC):/.test(line))
      .filter((line) => !line.endsWith(EXPECTED_ERROR));
    if (consumer.code !== 0 || errors.length > 0) {
      throw new Error(
        `psql failed: ${tail(redactText(errors.join("\n") || consumer.stderr, []))}`,
      );
    }
  });
}
