// pgBackRest repository config and `pgbackrest info --output=json` parsing. Pure functions.
import { z } from "zod/v4";

export const DEFAULT_STANZA = "main";

export type RepoRetention =
  | { type: "time"; days: number }
  | { type: "count"; full: number };

export interface S3Endpoint {
  host: string;
  port: number | null;
  verifyTls: boolean;
  uriStyle: "host" | "path";
}

export interface RepoSettings {
  type?: "s3";
  endpoint: S3Endpoint;
  region: string;
  bucket: string;
  // One prefix per database, e.g. "/0b5c…". Each database also has its own cipher pass.
  path: string;
  accessKey: string;
  secretKey: string;
  cipherPass: string;
  retention: RepoRetention;
}

// A repository on an SFTP server, e.g. a Storage Box sub-account. pgBackRest logs in with a key only.
export interface SftpRepoSettings {
  type: "sftp";
  host: string;
  port: number;
  user: string;
  privateKeyFile: string;
  publicKeyFile: string;
  // pgBackRest accepts only the host keys in this file.
  knownHostsFile: string;
  path: string;
  cipherPass: string;
  retention: RepoRetention;
}

export interface PgbackrestConfigInput {
  repo: RepoSettings | SftpRepoSettings;
  stanza: string;
  pgDataPath: string;
  pgSocketPath?: string;
  pgPort?: number;
  processMax: number;
  archiveAsync: boolean;
  spoolPath?: string;
  // Restore and test-restore configs log to the console only.
  logPath?: string | null;
}

// Parses "https://fsn1.your-objectstorage.com" or "https://minio:9000" into pgBackRest's endpoint options.
export function parseS3Endpoint(
  url: string,
  options: { uriStyle?: "host" | "path"; verifyTls?: boolean } = {},
): S3Endpoint {
  const parsed = new URL(url);
  if (parsed.protocol !== "https:") {
    throw new Error("pgBackRest talks to S3 over HTTPS only.");
  }
  return {
    host: parsed.hostname,
    port: parsed.port === "" ? null : Number(parsed.port),
    verifyTls: options.verifyTls ?? true,
    uriStyle: options.uriStyle ?? "host",
  };
}

// The endpoint template holds "{location}", e.g. "https://{location}.your-objectstorage.com".
export function endpointForLocation(template: string, location: string) {
  if (!/^[a-z0-9-]+$/.test(location)) {
    throw new Error(`Invalid location "${location}".`);
  }
  return template.replaceAll("{location}", location);
}

function assertSafeValue(key: string, value: string) {
  if (value === "" || /[\r\n\0]/.test(value) || value !== value.trim()) {
    throw new Error(`pgBackRest option ${key} has an unsafe value.`);
  }
}

function line(key: string, value: string | number | boolean) {
  const text = typeof value === "boolean" ? (value ? "y" : "n") : String(value);
  assertSafeValue(key, text);
  return `${key}=${text}`;
}

function assertStanza(stanza: string) {
  if (!/^[a-z][a-z0-9_-]{0,62}$/.test(stanza)) {
    throw new Error(`Invalid stanza name "${stanza}".`);
  }
}

function s3Lines(repo: RepoSettings) {
  return [
    line("repo1-type", "s3"),
    line("repo1-s3-endpoint", repo.endpoint.host),
    ...(repo.endpoint.port === null
      ? []
      : [line("repo1-storage-port", repo.endpoint.port)]),
    line("repo1-s3-uri-style", repo.endpoint.uriStyle),
    ...(repo.endpoint.verifyTls
      ? []
      : [line("repo1-storage-verify-tls", false)]),
    line("repo1-s3-region", repo.region),
    line("repo1-s3-bucket", repo.bucket),
    line("repo1-s3-key", repo.accessKey),
    line("repo1-s3-key-secret", repo.secretKey),
  ];
}

// Strict host key checking against our own known_hosts file only: an unknown or changed key fails.
function sftpLines(repo: SftpRepoSettings) {
  if (!/^[a-z0-9.-]{1,253}$/.test(repo.host)) {
    throw new Error(`Invalid SFTP host "${repo.host}".`);
  }
  if (!/^[a-z0-9_-]{1,64}$/.test(repo.user)) {
    throw new Error(`Invalid SFTP user "${repo.user}".`);
  }
  for (const file of [
    repo.privateKeyFile,
    repo.publicKeyFile,
    repo.knownHostsFile,
  ]) {
    if (!file.startsWith("/")) {
      throw new Error("SFTP key and known hosts files need absolute paths.");
    }
  }
  return [
    line("repo1-type", "sftp"),
    line("repo1-sftp-host", repo.host),
    line("repo1-sftp-host-port", repo.port),
    line("repo1-sftp-host-user", repo.user),
    line("repo1-sftp-private-key-file", repo.privateKeyFile),
    line("repo1-sftp-public-key-file", repo.publicKeyFile),
    line("repo1-sftp-host-key-check-type", "strict"),
    line("repo1-sftp-known-host", repo.knownHostsFile),
    line("repo1-sftp-host-key-hash-type", "sha256"),
  ];
}

// Renders /etc/pgbackrest/pgbackrest.conf. The result contains the repository credentials or key path and the cipher pass.
export function renderPgbackrestConfig(input: PgbackrestConfigInput) {
  const { repo } = input;
  assertStanza(input.stanza);
  if (!repo.path.startsWith("/")) {
    throw new Error("The repository path must start with a slash.");
  }
  const global = [
    "[global]",
    ...(repo.type === "sftp" ? sftpLines(repo) : s3Lines(repo)),
    line("repo1-path", repo.path),
    line("repo1-cipher-type", "aes-256-cbc"),
    line("repo1-cipher-pass", repo.cipherPass),
    line("repo1-retention-full-type", repo.retention.type),
    line(
      "repo1-retention-full",
      repo.retention.type === "time"
        ? repo.retention.days
        : repo.retention.full,
    ),
    // Bundles small files into larger ones. Object Storage bills at least 64 kB per object; SFTP gets fewer round trips.
    line("repo1-bundle", true),
    line("compress-type", "zst"),
    line("process-max", input.processMax),
    line("start-fast", true),
    line("archive-async", input.archiveAsync),
    ...(input.archiveAsync
      ? [line("spool-path", input.spoolPath ?? "/var/spool/pgbackrest")]
      : []),
    ...(input.logPath === null
      ? [line("log-level-file", "off")]
      : [
          line("log-path", input.logPath ?? "/var/log/pgbackrest"),
          line("log-level-file", "info"),
        ]),
    line("log-level-console", "warn"),
  ];
  const stanza = [
    `[${input.stanza}]`,
    line("pg1-path", input.pgDataPath),
    ...(input.pgSocketPath
      ? [line("pg1-socket-path", input.pgSocketPath)]
      : []),
    ...(input.pgPort ? [line("pg1-port", input.pgPort)] : []),
  ];
  return `${[...global, "", ...stanza].join("\n")}\n`;
}

// pgBackRest's archive_command. %p is the WAL file Postgres hands over.
export function archiveCommand(stanza: string, configPath?: string) {
  assertStanza(stanza);
  const config = configPath ? ` --config=${configPath}` : "";
  return `pgbackrest${config} --stanza=${stanza} archive-push %p`;
}

export function restoreCommand(stanza: string, configPath: string) {
  assertStanza(stanza);
  return `pgbackrest --config=${configPath} --stanza=${stanza} archive-get %f "%p"`;
}

// `pgbackrest restore` arguments for a target. A restore always goes to an empty data directory.
export function restoreArgs(input: {
  stanza: string;
  configPath: string;
  pgDataPath: string;
  target:
    | { type: "latest" }
    | { type: "time"; time: string }
    | { type: "backup"; label: string };
  // Where WAL comes from after the restore. Defaults to the same config.
  archiveGetConfigPath?: string;
  // Test restores must not archive into the source repository.
  extraRecoveryOptions?: string[];
}) {
  assertStanza(input.stanza);
  const args = [
    `--config=${input.configPath}`,
    `--stanza=${input.stanza}`,
    `--pg1-path=${input.pgDataPath}`,
    "--log-level-console=info",
  ];
  switch (input.target.type) {
    case "latest":
      args.push("--type=default");
      break;
    case "time":
      args.push(
        "--type=time",
        `--target=${toPgTimestamp(input.target.time)}`,
        "--target-action=promote",
      );
      break;
    case "backup":
      assertBackupLabel(input.target.label);
      args.push(
        `--set=${input.target.label}`,
        "--type=immediate",
        "--target-action=promote",
      );
      break;
  }
  args.push(
    `--recovery-option=restore_command=${restoreCommand(input.stanza, input.archiveGetConfigPath ?? input.configPath)}`,
  );
  for (const option of input.extraRecoveryOptions ?? []) {
    args.push(`--recovery-option=${option}`);
  }
  args.push("restore");
  return args;
}

export function assertBackupLabel(label: string) {
  if (!/^\d{8}-\d{6}F(_\d{8}-\d{6}[DI])?$/.test(label)) {
    throw new Error(`Invalid backup label "${label}".`);
  }
}

// Postgres reads recovery_target_time as a timestamp with time zone. UTC with an explicit offset is unambiguous.
export function toPgTimestamp(iso: string) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) throw new Error(`Invalid time "${iso}".`);
  return `${date.toISOString().replace("T", " ").replace("Z", "")}+00`;
}

const infoBackupSchema = z.object({
  label: z.string(),
  type: z.enum(["full", "diff", "incr"]),
  error: z.boolean().optional(),
  prior: z.string().nullable().optional(),
  reference: z.array(z.string()).nullable().optional(),
  timestamp: z.object({ start: z.number(), stop: z.number() }),
  archive: z
    .object({ start: z.string().nullable(), stop: z.string().nullable() })
    .nullable()
    .optional(),
  info: z
    .object({
      size: z.number().optional(),
      delta: z.number().optional(),
      repository: z
        .object({
          size: z.number().optional(),
          delta: z.number().optional(),
        })
        .optional(),
    })
    .optional(),
  database: z.object({ id: z.number() }).optional(),
});

const infoStanzaSchema = z.object({
  name: z.string(),
  status: z.object({ code: z.number(), message: z.string() }),
  cipher: z.string().optional(),
  backup: z.array(infoBackupSchema).default([]),
  archive: z
    .array(
      z.object({
        id: z.string(),
        min: z.string().nullable().optional(),
        max: z.string().nullable().optional(),
      }),
    )
    .default([]),
  db: z.array(z.object({ id: z.number(), version: z.string() })).default([]),
});

export interface BackupEntry {
  label: string;
  type: "full" | "diff" | "incr";
  startedAt: string;
  stoppedAt: string;
  sizeBytes: number | null;
  deltaBytes: number | null;
  repoSizeBytes: number | null;
  // What this backup itself stored in the repository. Diff and incr backups reference older files.
  repoDeltaBytes: number | null;
  walStart: string | null;
  walStop: string | null;
  prior: string | null;
  error: boolean;
}

export interface BackupTimeline {
  stanza: string;
  status: { code: number; message: string };
  cipher: string | null;
  pgVersion: string | null;
  backups: BackupEntry[];
  walMin: string | null;
  walMax: string | null;
}

function isoFromEpoch(seconds: number) {
  return new Date(seconds * 1000).toISOString();
}

// Parses `pgbackrest info --output=json` for one stanza. Returns null when the stanza is missing or the JSON is not info output.
export function parsePgbackrestInfo(
  raw: unknown,
  stanza = DEFAULT_STANZA,
): BackupTimeline | null {
  const parsed = z.array(infoStanzaSchema).safeParse(raw);
  if (!parsed.success) return null;
  const entry = parsed.data.find((item) => item.name === stanza);
  if (!entry) return null;
  const backups = entry.backup
    .map((backup): BackupEntry => ({
      label: backup.label,
      type: backup.type,
      startedAt: isoFromEpoch(backup.timestamp.start),
      stoppedAt: isoFromEpoch(backup.timestamp.stop),
      sizeBytes: backup.info?.size ?? null,
      deltaBytes: backup.info?.delta ?? null,
      repoSizeBytes: backup.info?.repository?.size ?? null,
      repoDeltaBytes: backup.info?.repository?.delta ?? null,
      walStart: backup.archive?.start ?? null,
      walStop: backup.archive?.stop ?? null,
      prior: backup.prior ?? null,
      error: backup.error ?? false,
    }))
    .sort((a, b) => a.stoppedAt.localeCompare(b.stoppedAt));
  const currentDb = entry.db.at(-1);
  const archives = entry.archive;
  const walMin = archives
    .map((archive) => archive.min ?? null)
    .filter((value): value is string => value !== null)
    .sort()[0];
  const walMax = archives
    .map((archive) => archive.max ?? null)
    .filter((value): value is string => value !== null)
    .sort()
    .at(-1);
  return {
    stanza: entry.name,
    status: entry.status,
    cipher: entry.cipher ?? null,
    pgVersion: currentDb?.version ?? null,
    backups,
    walMin: walMin ?? null,
    walMax: walMax ?? null,
  };
}

// The span a point-in-time restore can reach: from the end of the oldest good backup
// to the newest archived WAL. Without WAL after the newest backup, the window ends at that backup.
export function recoverableWindow(
  timeline: BackupTimeline | null,
  lastArchivedAt: string | null,
): { earliest: string; latest: string } | null {
  if (!timeline) return null;
  const good = timeline.backups.filter(
    (backup) => !backup.error && backup.walStart !== null,
  );
  const first = good[0];
  const last = good.at(-1);
  if (!first || !last) return null;
  const latest =
    lastArchivedAt && lastArchivedAt > last.stoppedAt
      ? lastArchivedAt
      : last.stoppedAt;
  return { earliest: first.stoppedAt, latest };
}

// Bytes the repository holds, as pgBackRest reports them.
export function repositoryBytes(timeline: BackupTimeline | null) {
  if (!timeline) return 0;
  return timeline.backups.reduce(
    (sum, backup) => sum + (backup.repoDeltaBytes ?? backup.repoSizeBytes ?? 0),
    0,
  );
}
