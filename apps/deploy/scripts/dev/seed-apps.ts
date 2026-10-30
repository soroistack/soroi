// Seeds apps for the pilot user, so the Apps pages, the server page and the Home orbit map
// have data in development. No agent connects in dev, so these rows stand in for heartbeats.
// It also seeds an extra disk on apps-fsn-1, a file storage box and two DNS zones: one points
// at apps-fsn-1, one points nowhere. The rows stand in for the mirror; Hetzner has none of them.
// apps-fsn-1 gets a shared Postgres with databases for shop and guestbook, two weeks of backups,
// live metrics and a one-time password waiting on shop's Database tab.
// Run: node_modules/.bin/dotenv -- node_modules/.bin/tsx scripts/dev/seed-apps.ts [email]
import { randomBytes } from "node:crypto";
import { eq, inArray } from "drizzle-orm";

import type { HostMetrics } from "../../src/features/apps/host-protocol";
import type { BackupEntry } from "../../src/features/databases/engines/postgres/pgbackrest";
import type { StorageBox } from "../../src/providers/hetzner/resources/storage-boxes";
import type { Volume } from "../../src/providers/hetzner/resources/volumes";
import type {
  DnsRecordSet,
  DnsZone as Zone,
} from "../../src/providers/hetzner/resources/zones";
import { user } from "../../src/features/accounts/server/auth-schema";
import { databaseEnv } from "../../src/features/app-databases/app-databases";
import {
  AppDatabase,
  AppDatabaseReveal,
  AppPostgres,
} from "../../src/features/app-databases/server/schema";
import {
  App,
  AppDomain,
  AppEnvVar,
  AppServer,
  AppServerMetricSample,
  Deployment,
  DeploymentLog,
  GitConnection,
} from "../../src/features/apps/server/schema";
import {
  BackupAccount,
  BackupBox,
} from "../../src/features/backup-boxes/server/schema";
import { CloudResource } from "../../src/features/cloud-resources/server/schema";
import { ManagedDatabase } from "../../src/features/databases/server/schema";
import { DnsZone } from "../../src/features/dns/server/schema";
import {
  Workspace,
  WorkspaceMember,
} from "../../src/features/workspaces/server/schema";
import { db, pool } from "../../src/platform/db";
import { env } from "../../src/platform/env";
import { secrets } from "../../src/platform/secrets";

// Fixed IDs, so test links stay the same and a rerun replaces the rows.
const ID = (suffix: string) =>
  `a995eed0-0000-4000-8000-${suffix.padStart(12, "0")}`;
const SERVER_1 = ID("51");
const SERVER_2 = ID("52");
const DB_SERVER = ID("53");
const VOLUME = ID("54");
const ZONE = ID("55");
const LOOSE_ZONE = ID("56");
const STORAGE_BOX = ID("57");
const APP_SERVER_1 = ID("61");
const APP_SERVER_2 = ID("62");
const DATABASE = ID("71");
const GIT = ID("81");
const SHOP = ID("a1");
const GUESTBOOK = ID("a2");
const DOCS = ID("a3");
const API = ID("a4");
const DEPLOY = (app: string, n: number) => ID(`d${app}${n}`);
const POSTGRES = ID("91");
const SHOP_DB = ID("92");
const GUESTBOOK_DB = ID("93");
const BACKUP_BOX = ID("94");
const BACKUP_ACCOUNT = ID("95");
const HETZNER_IDS = {
  server1: "9501",
  server2: "9502",
  dbServer: "9503",
  volume: "9701",
  zone: "9801",
  looseZone: "9802",
  storageBox: "9901",
};
const NETWORK_ID = 9601;

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const MB = 1024 * 1024;
const GB = 1024 * MB;

function serverData(input: {
  id: number;
  name: string;
  location: string;
  type: { name: string; cores: number; memoryGb: number; diskGb: number };
  ipv4: string;
  ipv6: string;
  createdAt: Date;
  networkIp: string;
  volumeIds?: number[];
}) {
  return {
    id: input.id,
    name: input.name,
    status: "running",
    createdAt: input.createdAt.toISOString(),
    location: input.location,
    serverType: { ...input.type, architecture: "x86" },
    image: { id: 161547269, name: "ubuntu-24.04", osFlavor: "ubuntu" },
    ipv4: input.ipv4,
    ipv6: input.ipv6,
    primaryIpv4Id: null,
    primaryIpv6Id: null,
    placementGroupId: null,
    privateNetworks: [{ networkId: NETWORK_ID, ip: input.networkIp }],
    firewallIds: [],
    volumeIds: input.volumeIds ?? [],
    labels: {},
    locked: false,
    rescueEnabled: false,
    backupWindow: "22-02",
    protection: { delete: false, rebuild: false },
    primaryDiskGb: input.type.diskGb,
    traffic: {
      includedBytes: 20 * 1024 ** 4,
      outgoingBytes: 3 * GB,
      ingoingBytes: 9 * GB,
    },
  };
}

function hostMetrics(input: {
  cpu: number;
  memoryUsedGb: number;
  memoryTotalGb: number;
  apps: {
    slug: string;
    cpu: number;
    memoryMb: number;
    limitMb: number;
    state?: HostMetrics["apps"][number]["state"];
  }[];
}): HostMetrics {
  return {
    cpuPercent: input.cpu,
    memoryUsedBytes: Math.round(input.memoryUsedGb * GB),
    memoryTotalBytes: Math.round(input.memoryTotalGb * GB),
    diskUsedBytes: 14 * GB,
    diskTotalBytes: 40 * GB,
    apps: input.apps.map((app) => ({
      appSlug: app.slug,
      state: app.state ?? "running",
      image: `orbit/${app.slug}:current`,
      cpuPercent: app.cpu,
      memoryBytes: app.memoryMb * MB,
      memoryLimitBytes: app.limitMb * MB,
      restarts: 0,
    })),
  };
}

// A wave over 24 h, every 10 minutes, so the averages and the advice have data.
function samples(
  appServerId: string,
  now: Date,
  input: {
    cpu: number;
    swing: number;
    memoryGb: number;
    totalGb: number;
    apps: { slug: string; share: number; memoryMb: number }[];
  },
) {
  const rows: (typeof AppServerMetricSample.$inferInsert)[] = [];
  for (let step = 143; step >= 0; step -= 1) {
    const at = new Date(now.getTime() - step * 10 * MINUTE);
    const wave = Math.sin((step / 144) * Math.PI * 2);
    const cpu = Math.max(1, input.cpu + wave * input.swing);
    rows.push({
      appServerId,
      at,
      cpuPercent: cpu,
      memoryUsedBytes: Math.round((input.memoryGb + wave * 0.1) * GB),
      memoryTotalBytes: input.totalGb * GB,
      apps: input.apps.map((app) => ({
        appSlug: app.slug,
        cpuPercent: cpu * app.share,
        memoryBytes: app.memoryMb * MB,
      })),
    });
  }
  return rows;
}

const SHA = (seed: string) => seed.repeat(40).slice(0, 40);

// Two weeks of backups as pgBackRest reports them: a full one each Sunday, a diff each other night.
function backupTimeline(now: Date): BackupEntry[] {
  const entries: BackupEntry[] = [];
  let lastFull = "";
  for (let day = 13; day >= 0; day -= 1) {
    const start = new Date(now.getTime() - day * 24 * HOUR);
    start.setUTCHours(2, 0, 0, 0);
    if (start > now) continue;
    const stop = new Date(start.getTime() + 3 * MINUTE);
    const stamp = start
      .toISOString()
      .replace(/[-:]/g, "")
      .replace("T", "-")
      .slice(0, 15);
    const full = start.getUTCDay() === 0 || lastFull === "";
    const label = full ? `${stamp}F` : `${lastFull}F_${stamp}D`;
    if (full) lastFull = stamp;
    const size = (full ? 48 : 3) * MB + day * 200_000;
    entries.push({
      label,
      type: full ? "full" : "diff",
      startedAt: start.toISOString(),
      stoppedAt: stop.toISOString(),
      sizeBytes: full ? 61 * MB : 64 * MB,
      deltaBytes: size,
      repoSizeBytes: Math.round(size / 3),
      repoDeltaBytes: Math.round(size / 3),
      walStart: "000000010000000000000010",
      walStop: "000000010000000000000011",
      prior: full ? null : `${lastFull}F`,
      error: false,
    });
  }
  return entries;
}

function postgresMetrics(now: Date, backups: BackupEntry[]) {
  const last = backups.at(-1);
  return {
    up: true,
    version: "17.6",
    memoryBytes: 168 * MB,
    memoryLimitBytes: 512 * MB,
    connections: 7,
    maxConnections: 100,
    databases: [
      { name: "guestbook", sizeBytes: 9 * MB, connections: 2 },
      { name: "shop", sizeBytes: 54 * MB, connections: 5 },
    ],
    lastArchivedAt: new Date(now.getTime() - 2 * MINUTE).toISOString(),
    lastFailedArchiveAt: null,
    lastBackup: last
      ? { label: last.label, type: last.type, stoppedAt: last.stoppedAt }
      : null,
    restoreRunning: false,
  };
}

// The extra disk, file storage and zones for the orbit map. main() deletes the rows first.
async function seedStorageAndDomains(input: {
  workspaceId: string;
  projectId: string;
  now: Date;
}) {
  const { workspaceId, projectId, now } = input;
  const created = new Date(now.getTime() - 7 * 24 * HOUR);
  const row = <T extends { name: string }>(
    id: string,
    kind: "volume" | "zone" | "storage_box",
    hetznerId: string,
    data: T,
    status: string,
    location: string | null,
  ) => ({
    id,
    workspaceId,
    hetznerProjectId: projectId,
    kind,
    hetznerId,
    name: data.name,
    hetznerName: `ws-${data.name}`,
    data,
    status,
    location,
    managedBy: null,
    createdAt: created,
  });
  const volume: Volume = {
    id: Number(HETZNER_IDS.volume),
    name: "shop-uploads",
    status: "available",
    sizeGb: 20,
    location: "fsn1",
    assignee: { type: "server", id: Number(HETZNER_IDS.server1) },
    linuxDevice: `/dev/disk/by-id/scsi-0HC_Volume_${HETZNER_IDS.volume}`,
    format: "ext4",
    labels: {},
    protection: { delete: false },
    createdAt: created.toISOString(),
  };
  const box: StorageBox = {
    id: Number(HETZNER_IDS.storageBox),
    name: "team-files",
    status: "active",
    type: { name: "bx11", sizeBytes: 1024 * GB, deprecation: null },
    location: "fsn1",
    username: "u409901",
    server: "u409901.your-storagebox.de",
    access: {
      reachableExternally: false,
      samba: false,
      ssh: true,
      webdav: false,
      zfs: false,
    },
    snapshotPlan: null,
    usage: {
      totalBytes: 312 * GB,
      dataBytes: 290 * GB,
      snapshotBytes: 22 * GB,
    },
    labels: {},
    protection: { delete: false },
    createdAt: created.toISOString(),
  };
  const zone = (id: string, name: string, delegated: boolean): Zone => ({
    id: Number(id),
    name,
    mode: "primary",
    status: "ok",
    ttl: 3600,
    recordCount: 0,
    nameservers: {
      assigned: ["hydrogen.ns.hetzner.com", "oxygen.ns.hetzner.com"],
      delegated: delegated
        ? ["hydrogen.ns.hetzner.com", "oxygen.ns.hetzner.com"]
        : [],
    },
    delegationStatus: delegated ? "valid" : "invalid",
    labels: {},
    protection: { delete: false },
    createdAt: created.toISOString(),
  });
  const records = (
    zoneId: string,
    sets: { name: string; type: DnsRecordSet["type"]; values: string[] }[],
  ): DnsRecordSet[] =>
    sets.map((set) => ({
      id: `${set.name}/${set.type}`,
      zoneId: Number(zoneId),
      name: set.name,
      type: set.type,
      ttl: null,
      records: set.values.map((value) => ({ value })),
      labels: {},
    }));
  const pointed = zone(HETZNER_IDS.zone, "orbit-pilot.app", true);
  const loose = zone(HETZNER_IDS.looseZone, "orbit-pilot.net", false);

  // Zone names are unique across Orbit. A zone someone made by hand keeps its name.
  const taken = new Set(
    (
      await db
        .select({ name: DnsZone.name })
        .from(DnsZone)
        .where(inArray(DnsZone.name, [pointed.name, loose.name]))
    ).map((entry) => entry.name),
  );
  for (const name of taken) console.warn(`Skipped zone ${name}: it exists.`);
  await db
    .insert(CloudResource)
    .values([
      row(VOLUME, "volume", HETZNER_IDS.volume, volume, "available", "fsn1"),
      row(
        STORAGE_BOX,
        "storage_box",
        HETZNER_IDS.storageBox,
        box,
        "active",
        "fsn1",
      ),
      ...(taken.has(pointed.name)
        ? []
        : [row(ZONE, "zone", HETZNER_IDS.zone, pointed, "ok", null)]),
      ...(taken.has(loose.name)
        ? []
        : [row(LOOSE_ZONE, "zone", HETZNER_IDS.looseZone, loose, "ok", null)]),
    ]);
  const zoneRows = [
    {
      resourceId: ZONE,
      workspaceId,
      name: pointed.name,
      recordsSyncedAt: now,
      recordSets: records(HETZNER_IDS.zone, [
        {
          name: "@",
          type: "NS",
          values: pointed.nameservers.assigned.map((ns) => `${ns}.`),
        },
        { name: "@", type: "A", values: ["203.0.113.21"] },
        { name: "@", type: "AAAA", values: ["2001:db8:21::1"] },
        { name: "www", type: "A", values: ["203.0.113.21"] },
        { name: "@", type: "MX", values: ["10 mail.orbit-pilot.app."] },
      ]),
    },
    {
      resourceId: LOOSE_ZONE,
      workspaceId,
      name: loose.name,
      recordsSyncedAt: now,
      recordSets: records(HETZNER_IDS.looseZone, [
        { name: "@", type: "TXT", values: ['"v=spf1 -all"'] },
      ]),
    },
  ].filter((entry) => !taken.has(entry.name));
  if (zoneRows.length > 0) await db.insert(DnsZone).values(zoneRows);
}

async function main() {
  if (env.APP_ENV !== "development") {
    throw new Error("This seed runs only with APP_ENV=development.");
  }
  const email = process.argv[2] ?? "pilot@orbit.test";
  const [person] = await db
    .select({ id: user.id })
    .from(user)
    .where(eq(user.email, email));
  if (!person) throw new Error(`No user ${email}. Sign up first.`);
  const [membership] = await db
    .select({ workspaceId: WorkspaceMember.workspaceId })
    .from(WorkspaceMember)
    .where(eq(WorkspaceMember.userId, person.id));
  if (!membership) throw new Error(`${email} has no workspace.`);
  const workspaceId = membership.workspaceId;
  const [workspace] = await db
    .select({ projectId: Workspace.hetznerProjectId })
    .from(Workspace)
    .where(eq(Workspace.id, workspaceId));
  const projectId = workspace?.projectId;
  if (!projectId) {
    throw new Error(
      "The workspace has no Hetzner project yet. Launch anything once first.",
    );
  }

  const now = new Date();
  const appIds = [SHOP, GUESTBOOK, DOCS, API];
  // Cascades remove deployments, logs, env vars, domains and metric samples.
  await db
    .update(App)
    .set({ currentDeploymentId: null })
    .where(inArray(App.id, appIds));
  await db.delete(App).where(inArray(App.id, appIds));
  await db
    .delete(AppServer)
    .where(inArray(AppServer.id, [APP_SERVER_1, APP_SERVER_2]));
  await db.delete(ManagedDatabase).where(eq(ManagedDatabase.id, DATABASE));
  await db.delete(BackupAccount).where(eq(BackupAccount.id, BACKUP_ACCOUNT));
  await db.delete(GitConnection).where(eq(GitConnection.id, GIT));
  await db
    .delete(CloudResource)
    .where(
      inArray(CloudResource.id, [
        SERVER_1,
        SERVER_2,
        DB_SERVER,
        VOLUME,
        ZONE,
        LOOSE_ZONE,
        STORAGE_BOX,
      ]),
    );

  const resource = (
    id: string,
    hetznerId: string,
    data: ReturnType<typeof serverData>,
    managedBy: string | null,
  ) => ({
    id,
    workspaceId,
    hetznerProjectId: projectId,
    kind: "server" as const,
    hetznerId,
    name: data.name,
    hetznerName: `ws-${data.name}`,
    data,
    status: data.status,
    location: data.location,
    managedBy,
    createdAt: new Date(data.createdAt),
  });
  await db.insert(CloudResource).values([
    resource(
      SERVER_1,
      HETZNER_IDS.server1,
      serverData({
        id: Number(HETZNER_IDS.server1),
        name: "apps-fsn-1",
        location: "fsn1",
        type: { name: "cx23", cores: 2, memoryGb: 4, diskGb: 40 },
        ipv4: "203.0.113.21",
        ipv6: "2001:db8:21::/64",
        createdAt: new Date(now.getTime() - 9 * 24 * HOUR),
        networkIp: "10.0.1.2",
        volumeIds: [Number(HETZNER_IDS.volume)],
      }),
      null,
    ),
    resource(
      SERVER_2,
      HETZNER_IDS.server2,
      serverData({
        id: Number(HETZNER_IDS.server2),
        name: "apps-hel-1",
        location: "hel1",
        type: { name: "cx33", cores: 4, memoryGb: 8, diskGb: 80 },
        ipv4: "203.0.113.22",
        ipv6: "2001:db8:22::/64",
        createdAt: new Date(now.getTime() - 2 * 24 * HOUR),
        networkIp: "10.0.1.3",
      }),
      null,
    ),
    resource(
      DB_SERVER,
      HETZNER_IDS.dbServer,
      serverData({
        id: Number(HETZNER_IDS.dbServer),
        name: "db-shop-db",
        location: "fsn1",
        type: { name: "cx23", cores: 2, memoryGb: 4, diskGb: 40 },
        ipv4: "203.0.113.23",
        ipv6: "2001:db8:23::/64",
        createdAt: new Date(now.getTime() - 9 * 24 * HOUR),
        networkIp: "10.0.1.5",
      }),
      `database:${DATABASE}`,
    ),
  ]);

  await seedStorageAndDomains({ workspaceId, projectId, now });

  await db.insert(ManagedDatabase).values({
    id: DATABASE,
    workspaceId,
    name: "shop-db",
    engine: "postgres",
    version: "17",
    status: "available",
    hetznerProjectId: projectId,
    location: "fsn1",
    serverResourceId: DB_SERVER,
    serverType: "cx23",
    volumeGb: 20,
    host: "10.0.1.5",
    port: 5432,
    adminRole: "app_admin",
    defaultDatabase: "app",
    encryptedBackupCipherPass: secrets.encrypt(
      randomBytes(32).toString("base64url"),
    ),
    backupBucket: "orbit-dev-fsn1",
    backupRepoPath: `/${DATABASE}`,
    backupRetentionDays: 14,
    lastHeartbeatAt: null,
    createdAt: new Date(now.getTime() - 9 * 24 * HOUR),
  });

  await db.insert(GitConnection).values({
    id: GIT,
    workspaceId,
    provider: "github",
    externalId: "seed-installation-1",
    accountLogin: "pilot-dev",
    createdByUserId: person.id,
  });

  const backups = backupTimeline(now);
  const busyApps = [
    { slug: "shop", cpu: 58, memoryMb: 410, limitMb: 512 },
    { slug: "guestbook", cpu: 21, memoryMb: 180, limitMb: 256 },
    { slug: "docs", cpu: 1, memoryMb: 38, limitMb: 128 },
  ];
  await db.insert(AppServer).values([
    {
      id: APP_SERVER_1,
      workspaceId,
      serverResourceId: SERVER_1,
      status: "ready",
      agentVersion: "0.4.0",
      lastHeartbeatAt: new Date(now.getTime() - 20_000),
      latestMetrics: {
        ...hostMetrics({
          cpu: 86,
          memoryUsedGb: 2.6,
          memoryTotalGb: 4,
          apps: busyApps,
        }),
        postgres: postgresMetrics(now, backups),
      },
      lastSampleAt: now,
    },
    {
      id: APP_SERVER_2,
      workspaceId,
      serverResourceId: SERVER_2,
      status: "ready",
      agentVersion: "0.4.0",
      lastHeartbeatAt: new Date(now.getTime() - 15_000),
      latestMetrics: hostMetrics({
        cpu: 9,
        memoryUsedGb: 1.6,
        memoryTotalGb: 8,
        apps: [{ slug: "api", cpu: 3, memoryMb: 140, limitMb: 512 }],
      }),
      lastSampleAt: now,
    },
  ]);
  await db.insert(AppServerMetricSample).values([
    ...samples(APP_SERVER_1, now, {
      cpu: 85,
      swing: 8,
      memoryGb: 2.4,
      totalGb: 4,
      apps: [
        { slug: "shop", share: 0.68, memoryMb: 400 },
        { slug: "guestbook", share: 0.25, memoryMb: 175 },
        { slug: "docs", share: 0.02, memoryMb: 30 },
      ],
    }),
    ...samples(APP_SERVER_2, new Date(now.getTime()), {
      cpu: 9,
      swing: 4,
      memoryGb: 1.6,
      totalGb: 8,
      apps: [{ slug: "api", share: 0.4, memoryMb: 140 }],
    }),
  ]);

  const build = {
    mode: "auto" as const,
    dockerfilePath: "Dockerfile",
    rootDirectory: ".",
  };
  const gitApp = (input: {
    id: string;
    name: string;
    serverId: string;
    appServerId: string;
    repo: string;
    port: number;
    memoryMb: number;
    status: "live" | "failed" | "deploying";
    build?: typeof App.$inferInsert.build;
    releaseCommand?: string;
  }) => ({
    id: input.id,
    workspaceId,
    name: input.name,
    slug: input.name,
    serverResourceId: input.serverId,
    appServerId: input.appServerId,
    sourceMode: "git" as const,
    gitConnectionId: GIT,
    gitProvider: "github" as const,
    repoFullName: input.repo,
    repoId: String(700_000 + input.port),
    repoCloneUrl: `https://github.com/${input.repo}.git`,
    branch: "main",
    build: input.build ?? build,
    port: input.port,
    healthCheckPath: "/",
    memoryMb: input.memoryMb,
    cpus: 1,
    releaseCommand: input.releaseCommand ?? null,
    status: input.status,
    createdAt: new Date(now.getTime() - 8 * 24 * HOUR),
  });
  await db.insert(App).values([
    gitApp({
      id: SHOP,
      name: "shop",
      serverId: SERVER_1,
      appServerId: APP_SERVER_1,
      repo: "pilot-dev/shop",
      port: 3000,
      memoryMb: 512,
      status: "live",
      releaseCommand: "npx prisma migrate deploy",
    }),
    gitApp({
      id: GUESTBOOK,
      name: "guestbook",
      serverId: SERVER_1,
      appServerId: APP_SERVER_1,
      repo: "pilot-dev/guestbook-php",
      port: 8080,
      memoryMb: 256,
      status: "live",
      build: { ...build, mode: "railpack" },
    }),
    gitApp({
      id: DOCS,
      name: "docs",
      serverId: SERVER_1,
      appServerId: APP_SERVER_1,
      repo: "pilot-dev/docs-site",
      port: 8080,
      memoryMb: 128,
      status: "live",
      build: { ...build, mode: "railpack", buildCommand: "npm run build" },
    }),
    gitApp({
      id: API,
      name: "api",
      serverId: SERVER_2,
      appServerId: APP_SERVER_2,
      repo: "pilot-dev/api",
      port: 8000,
      memoryMb: 512,
      status: "deploying",
    }),
  ]);

  const at = (minutesAgo: number) =>
    new Date(now.getTime() - minutesAgo * MINUTE);
  const deployment = (input: {
    app: string;
    n: number;
    trigger: "push" | "manual" | "ci" | "rollback";
    status:
      | "queued"
      | "building"
      | "releasing"
      | "live"
      | "failed"
      | "superseded";
    sha: string;
    message: string;
    author: string;
    minutesAgo: number;
    seconds: number | null;
    slug: string;
    rollbackOf?: string;
    error?: string;
  }) => {
    const id = DEPLOY(input.app, input.n);
    const created = at(input.minutesAgo);
    const started = new Date(created.getTime() + 2_000);
    return {
      id,
      appId:
        input.app === "1"
          ? SHOP
          : input.app === "2"
            ? GUESTBOOK
            : input.app === "3"
              ? DOCS
              : API,
      workspaceId,
      number: input.n,
      trigger: input.trigger,
      sourceKind: "git" as const,
      branch: "main",
      commitSha: SHA(input.sha),
      commitMessage: input.message,
      commitAuthor: input.author,
      image:
        input.status === "live" || input.status === "superseded"
          ? `orbit/${input.slug}:${id}`
          : null,
      rollbackOfId: input.rollbackOf ?? null,
      status: input.status,
      error: input.error ?? null,
      createdAt: created,
      startedAt: started,
      finishedAt:
        input.seconds === null
          ? null
          : new Date(started.getTime() + input.seconds * 1000),
    };
  };
  await db.insert(Deployment).values([
    deployment({
      app: "1",
      n: 1,
      trigger: "manual",
      status: "superseded",
      sha: "a1",
      message: "First version of the shop",
      author: "Kaarel",
      minutesAgo: 8 * 24 * 60,
      seconds: 94,
      slug: "shop",
    }),
    deployment({
      app: "1",
      n: 2,
      trigger: "push",
      status: "superseded",
      sha: "b2",
      message: "Add cart and Stripe checkout",
      author: "Kaarel",
      minutesAgo: 5 * 24 * 60,
      seconds: 71,
      slug: "shop",
    }),
    deployment({
      app: "1",
      n: 3,
      trigger: "push",
      status: "failed",
      sha: "c3",
      message: "Switch product images to WebP\n\nUses sharp at build time.",
      author: "Mari",
      minutesAgo: 3 * 24 * 60,
      seconds: 38,
      slug: "shop",
      error: "The build failed: npm run build exited with code 1.",
    }),
    deployment({
      app: "1",
      n: 4,
      trigger: "push",
      status: "superseded",
      sha: "d4",
      message: "Fix sharp install on Alpine",
      author: "Mari",
      minutesAgo: 3 * 24 * 60 - 25,
      seconds: 82,
      slug: "shop",
    }),
    deployment({
      app: "1",
      n: 5,
      trigger: "push",
      status: "superseded",
      sha: "e5",
      message: "Show stock levels on product pages",
      author: "Kaarel",
      minutesAgo: 26 * 60,
      seconds: 77,
      slug: "shop",
    }),
    deployment({
      app: "1",
      n: 6,
      trigger: "rollback",
      status: "live",
      sha: "d4",
      message: "Fix sharp install on Alpine",
      author: "Kaarel",
      minutesAgo: 25 * 60,
      seconds: 9,
      slug: "shop",
      rollbackOf: DEPLOY("1", 4),
    }),
    deployment({
      app: "2",
      n: 1,
      trigger: "push",
      status: "live",
      sha: "f6",
      message: "Guestbook with SQLite",
      author: "Kaarel",
      minutesAgo: 6 * 24 * 60,
      seconds: 64,
      slug: "guestbook",
    }),
    deployment({
      app: "3",
      n: 1,
      trigger: "push",
      status: "live",
      sha: "a7",
      message: "Docs: getting started",
      author: "Mari",
      minutesAgo: 2 * 24 * 60,
      seconds: 31,
      slug: "docs",
    }),
    deployment({
      app: "3",
      n: 2,
      trigger: "push",
      status: "failed",
      sha: "b8",
      message: "Docs: move to Astro 5",
      author: "Mari",
      minutesAgo: 40,
      seconds: 22,
      slug: "docs",
      error: "The build failed: astro build exited with code 1.",
    }),
    deployment({
      app: "4",
      n: 1,
      trigger: "manual",
      status: "building",
      sha: "c9",
      message: "FastAPI service for the shop's search",
      author: "Kaarel",
      minutesAgo: 1,
      seconds: null,
      slug: "api",
    }),
  ]);
  await db
    .update(App)
    .set({ currentDeploymentId: DEPLOY("1", 6) })
    .where(eq(App.id, SHOP));
  await db
    .update(App)
    .set({ currentDeploymentId: DEPLOY("2", 1) })
    .where(eq(App.id, GUESTBOOK));
  await db
    .update(App)
    .set({ currentDeploymentId: DEPLOY("3", 1) })
    .where(eq(App.id, DOCS));

  const RED = "\u001b[31m";
  const YELLOW = "\u001b[33m";
  const GREEN = "\u001b[32m";
  const RESET = "\u001b[0m";
  const log = (
    deploymentId: string,
    seq: number,
    stream: "build" | "release" | "deploy" | "runtime",
    lines: string[],
  ) => ({
    deploymentId,
    seq,
    stream,
    lines,
    createdAt: now,
  });
  const npmBuild = (extra: string[]) => [
    "#1 [internal] load build definition from Dockerfile",
    "#2 [internal] load metadata for docker.io/library/node:22-alpine",
    "#5 [deps 2/3] COPY package.json package-lock.json ./",
    "#6 [deps 3/3] RUN npm ci",
    "#6 12.4 added 412 packages, and audited 413 packages in 11s",
    `#6 12.5 ${YELLOW}npm warn${RESET} deprecated inflight@1.0.6: This module is not supported`,
    "#7 [build 2/2] RUN npm run build",
    "#7 0.6 > shop@1.4.0 build",
    "#7 0.6 > next build",
    ...extra,
  ];
  await db
    .insert(DeploymentLog)
    .values([
      log(
        DEPLOY("1", 3),
        0,
        "build",
        npmBuild([
          "#7 8.1 Creating an optimized production build ...",
          `#7 9.3 ${RED}Error: Could not load the "sharp" module using the linuxmusl-x64 runtime${RESET}`,
          `#7 9.3 ${RED}Possible solutions: npm install --os=linux --libc=musl --cpu=x64 sharp${RESET}`,
          `#7 9.4 ${RED}npm error code 1${RESET}`,
          'ERROR: failed to solve: process "/bin/sh -c npm run build" did not complete successfully: exit code: 1',
        ]),
      ),
      log(DEPLOY("1", 6), 0, "deploy", [
        "Rolling back to deploy #4 (image orbit/shop:" + DEPLOY("1", 4) + ")",
        "Starting container shop-6 with 512 MB and 1 CPU",
        "Waiting for http://shop-6:3000/ to answer",
        `${GREEN}Health check passed in 2.1 s${RESET}`,
        "Routing shop.combobulator.app to shop-6",
        "Stopped shop-5",
      ]),
      log(DEPLOY("1", 6), 1, "runtime", [
        "▲ Next.js 15.3.1",
        "- Local: http://localhost:3000",
        "✓ Ready in 412ms",
      ]),
      log(DEPLOY("2", 1), 0, "build", [
        "Detected PHP 8.3 (composer.json)",
        "Installing composer dependencies",
        "Generating optimized autoload files",
        "Image orbit/guestbook built in 58 s",
      ]),
      log(DEPLOY("2", 1), 1, "deploy", [
        "Starting container guestbook-1 with 256 MB and 1 CPU",
        `${GREEN}Health check passed in 0.8 s${RESET}`,
      ]),
      log(DEPLOY("3", 2), 0, "build", [
        "Detected Node 22 static site (astro)",
        "Running npm run build",
        "10%\r40%\r100% building client",
        `${RED}[ERROR] [vite] Could not resolve "./components/Hero.astro" from "src/pages/index.astro"${RESET}`,
        `${RED}npm error code 1${RESET}`,
        "The build failed. The live version keeps running.",
      ]),
      log(DEPLOY("4", 1), 0, "build", [
        "Detected Python 3.12 (pyproject.toml)",
        "Installing dependencies with uv",
        "Resolved 38 packages in 412ms",
        "Building image orbit/api ...",
      ]),
    ]);

  const envRows = (appId: string, keys: string[]) =>
    keys.map((key) => ({
      appId,
      key,
      encryptedValue: secrets.encrypt(randomBytes(16).toString("hex")),
    }));
  // A stand-in backup box and the sub-account of apps-fsn-1. Nothing in dev talks to them.
  await db
    .insert(BackupBox)
    .values({
      id: BACKUP_BOX,
      hetznerProjectId: projectId,
      hetznerId: 9_999_001,
      name: "orbit-pg-backups-dev",
      location: "fsn1",
      host: "u900001.your-storagebox.de",
      capacityBytes: 1024 ** 4,
      usedBytes: 3 * 1024 ** 3,
      subaccountLimit: 100,
      subaccountCount: 1,
      hostKeys: [
        "ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIOrbitDevStandInHostKey000000000000000000",
      ],
      snapshotPlanEnabled: true,
    })
    .onConflictDoNothing();
  await db.insert(BackupAccount).values({
    id: BACKUP_ACCOUNT,
    boxId: BACKUP_BOX,
    appServerId: APP_SERVER_1,
    workspaceId,
    hetznerSubaccountId: 9_999_101,
    username: "u900001-sub1",
    host: "u900001-sub1.your-storagebox.de",
    homeDirectory: `orbit-pg/${APP_SERVER_1}`,
    encryptedPassword: secrets.encrypt(randomBytes(24).toString("base64url")),
    status: "active",
  });

  // The shared Postgres on apps-fsn-1. Deleting the app server above removed the old rows.
  await db.insert(AppPostgres).values({
    id: POSTGRES,
    workspaceId,
    appServerId: APP_SERVER_1,
    serverResourceId: SERVER_1,
    version: "17",
    memoryMb: 512,
    status: "ready",
    serverVersion: "17.6 (Debian 17.6-1.pgdg120+1)",
    encryptedBackupCipherPass: secrets.encrypt(
      randomBytes(32).toString("base64url"),
    ),
    backupAccountId: BACKUP_ACCOUNT,
    backupRepoPath: "/postgres",
    backupRetentionDays: 14,
    backups,
    backupsSyncedAt: new Date(now.getTime() - 4 * MINUTE),
    lastArchivedAt: new Date(now.getTime() - 2 * MINUTE),
    createdAt: new Date(now.getTime() - 14 * 24 * HOUR),
  });
  const passwords = {
    shop: randomBytes(32).toString("base64url"),
    guestbook: randomBytes(32).toString("base64url"),
  };
  await db.insert(AppDatabase).values([
    {
      id: SHOP_DB,
      workspaceId,
      instanceId: POSTGRES,
      appId: SHOP,
      kind: "app",
      name: "shop",
      role: "shop",
      encryptedPassword: secrets.encrypt(passwords.shop),
      status: "ready",
      sizeBytes: 54 * MB,
      createdAt: new Date(now.getTime() - 14 * 24 * HOUR),
    },
    {
      id: GUESTBOOK_DB,
      workspaceId,
      instanceId: POSTGRES,
      appId: GUESTBOOK,
      kind: "app",
      name: "guestbook",
      role: "guestbook",
      encryptedPassword: secrets.encrypt(passwords.guestbook),
      status: "ready",
      sizeBytes: 9 * MB,
      createdAt: new Date(now.getTime() - 10 * 24 * HOUR),
    },
  ]);
  await db.insert(AppDatabaseReveal).values({
    appDatabaseId: SHOP_DB,
    workspaceId,
    userId: person.id,
    encryptedPassword: secrets.encrypt(passwords.shop),
    expiresAt: new Date(now.getTime() + 7 * 24 * HOUR),
  });
  const databaseEnvRows = (
    appId: string,
    input: Parameters<typeof databaseEnv>[0],
  ) =>
    Object.entries(databaseEnv(input)).map(([key, value]) => ({
      appId,
      key,
      encryptedValue: secrets.encrypt(value),
    }));

  await db.insert(AppEnvVar).values([
    ...databaseEnvRows(SHOP, {
      database: "shop",
      role: "shop",
      password: passwords.shop,
    }),
    ...envRows(SHOP, ["SESSION_SECRET", "STRIPE_SECRET_KEY"]),
    ...databaseEnvRows(GUESTBOOK, {
      database: "guestbook",
      role: "guestbook",
      password: passwords.guestbook,
    }),
    ...envRows(GUESTBOOK, ["APP_ENV"]),
  ]);
  await db.insert(AppDomain).values([
    {
      appId: SHOP,
      workspaceId,
      domain: "shop.combobulator.app",
      dnsMode: "external",
      status: "active",
      checkedAt: at(5),
    },
    {
      appId: SHOP,
      workspaceId,
      domain: "www.combobulator.app",
      dnsMode: "external",
      status: "pending_dns",
      statusMessage: "www.combobulator.app does not point at 203.0.113.21 yet.",
      checkedAt: at(5),
    },
    {
      appId: GUESTBOOK,
      workspaceId,
      domain: "guestbook.combobulator.app",
      dnsMode: "external",
      status: "active",
      checkedAt: at(5),
    },
  ]);

  console.log(`Seeded 2 app servers, 4 apps and 10 deploys for ${email}:`);
  console.log(`  shop      /apps/${SHOP}`);
  console.log(`  guestbook /apps/${GUESTBOOK}`);
  console.log(
    `  docs      /apps/${DOCS} (last deploy failed: ${DEPLOY("3", 2)})`,
  );
  console.log(`  api       /apps/${API} (building: ${DEPLOY("4", 1)})`);
  console.log(`  server    /servers/${SERVER_1} (busy, with advice)`);
  console.log(`  server    /servers/${SERVER_2} (room to spare)`);
  console.log(`  disk      /volumes/${VOLUME} (on apps-fsn-1)`);
  console.log(`  zone      /domains/${ZONE} (points at apps-fsn-1)`);
  console.log(`  zone      /domains/${LOOSE_ZONE} (points nowhere)`);
  console.log(`  storage   /storage-boxes/${STORAGE_BOX}`);
  console.log(
    `  postgres  /databases/shared/${POSTGRES} (on apps-fsn-1, shop and guestbook)`,
  );
  await pool.end();
}

await main();
