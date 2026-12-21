import type { AnyPgColumn } from "drizzle-orm/pg-core";
import type { MovePhase } from "~/features/apps/app-move";
import type { AppBuildSettings, PendingImage } from "~/features/apps/apps";
import type {
  HostMetrics,
  PublicPort,
  RuntimeFact,
} from "~/features/apps/host-protocol";
import type { Actor } from "~/features/operations/operations";
import { sql } from "drizzle-orm";
import { index, pgTable, uniqueIndex } from "drizzle-orm/pg-core";
import { APP_MOVE_PHASES, APP_MOVE_STATUSES } from "~/features/apps/app-move";
import {
  APP_DOMAIN_STATUSES,
  APP_RESOURCE_MODES,
  APP_SERVER_STATUSES,
  APP_STATUSES,
  DEPLOYMENT_STATUSES,
  DEPLOYMENT_TRIGGERS,
  DOMAIN_DNS_MODES,
  GIT_PROVIDERS,
  SOURCE_MODES,
} from "~/features/apps/apps";
import { BUILD_KINDS, LOG_STREAMS } from "~/features/apps/host-protocol";
import { CloudResource } from "~/features/cloud-resources/server/schema";
import { Workspace } from "~/features/workspaces/server/schema";

// The app server profile of a server: Docker, Caddy and the Dokkr agent in host mode.
// The mirror rewrites cloud_resource.data, so the profile lives here.
export const AppServer = pgTable(
  "app_server",
  (t) => ({
    id: t.uuid().primaryKey().defaultRandom(),
    workspaceId: t
      .uuid()
      .notNull()
      .references(() => Workspace.id, { onDelete: "cascade" }),
    serverResourceId: t
      .uuid()
      .notNull()
      .unique()
      .references(() => CloudResource.id, { onDelete: "cascade" }),
    status: t.text({ enum: APP_SERVER_STATUSES }).notNull(),
    statusMessage: t.text(),
    agentTokenHash: t.text(),
    bootstrapTokenHash: t.text(),
    bootstrapExpiresAt: t.timestamp({ withTimezone: true }),
    agentVersion: t.text(),
    // HOST_PROTOCOL_VERSION the agent reported last. Null before its first heartbeat.
    hostProtocol: t.integer(),
    agentSha256: t.text(),
    setupState: t.text(),
    lastHeartbeatAt: t.timestamp({ withTimezone: true }),
    latestMetrics: t.jsonb().$type<HostMetrics>(),
    // The last metrics sample time. Samples are kept at most every SAMPLE_EVERY_MS.
    lastSampleAt: t.timestamp({ withTimezone: true }),
    // Set when the silence alert went out, so it goes out once. The next heartbeat clears it.
    agentSilentAt: t.timestamp({ withTimezone: true }),
    // The newest SSH login the agent reported. Agents repeat recent logins until they age out.
    lastSshLoginAt: t.timestamp({ withTimezone: true }),
    // sha256 per security file: authorized_keys, sshd config, local sites, agent binary.
    // Null before the first report.
    securityFiles: t.jsonb().$type<Record<string, string>>(),
    // The last alert about an agent call from an address that is not the server's.
    unexpectedIpAt: t.timestamp({ withTimezone: true }),
    createdAt: t.timestamp({ withTimezone: true }).defaultNow().notNull(),
  }),
  (table) => [
    index("app_server_workspace_idx").on(table.workspaceId),
    uniqueIndex("app_server_agent_token_idx")
      .on(table.agentTokenHash)
      .where(sql`${table.agentTokenHash} is not null`),
    uniqueIndex("app_server_bootstrap_token_idx")
      .on(table.bootstrapTokenHash)
      .where(sql`${table.bootstrapTokenHash} is not null`),
  ],
);

// Downsampled heartbeats for the per-server advice (24 h averages), app limit advice (7 days)
// and the disk history.
export const AppServerMetricSample = pgTable(
  "app_server_metric_sample",
  (t) => ({
    id: t.uuid().primaryKey().defaultRandom(),
    appServerId: t
      .uuid()
      .notNull()
      .references(() => AppServer.id, { onDelete: "cascade" }),
    at: t.timestamp({ withTimezone: true }).notNull(),
    cpuPercent: t.doublePrecision().notNull(),
    memoryUsedBytes: t.bigint({ mode: "number" }).notNull(),
    memoryTotalBytes: t.bigint({ mode: "number" }).notNull(),
    // Null in samples taken before Dokkr kept the disk.
    diskUsedBytes: t.bigint({ mode: "number" }),
    diskTotalBytes: t.bigint({ mode: "number" }),
    diskFreeBytes: t.bigint({ mode: "number" }),
    apps: t
      .jsonb()
      .$type<
        {
          appSlug: string;
          cpuPercent: number;
          memoryBytes: number;
          memoryLimitBytes?: number;
        }[]
      >()
      .notNull(),
  }),
  (table) => [
    index("app_server_metric_sample_idx").on(table.appServerId, table.at),
  ],
);

// A GitHub App installation or a GitLab OAuth grant of a workspace.
// GitHub installation tokens are minted per use and never stored.
export const GitConnection = pgTable(
  "git_connection",
  (t) => ({
    id: t.uuid().primaryKey().defaultRandom(),
    workspaceId: t
      .uuid()
      .notNull()
      .references(() => Workspace.id, { onDelete: "cascade" }),
    provider: t.text({ enum: GIT_PROVIDERS }).notNull(),
    // GitHub installation ID, or GitLab user ID.
    externalId: t.text().notNull(),
    accountLogin: t.text().notNull(),
    // GitLab refresh token. GitLab rotates it on every refresh.
    encryptedRefreshToken: t.text(),
    createdByUserId: t.text(),
    createdAt: t.timestamp({ withTimezone: true }).defaultNow().notNull(),
  }),
  (table) => [
    index("git_connection_workspace_idx").on(table.workspaceId),
    // One GitHub installation belongs to one workspace.
    uniqueIndex("git_connection_github_idx")
      .on(table.externalId)
      .where(sql`${table.provider} = 'github'`),
    uniqueIndex("git_connection_gitlab_idx")
      .on(table.workspaceId, table.externalId)
      .where(sql`${table.provider} = 'gitlab'`),
  ],
);

export const App = pgTable(
  "app",
  (t) => ({
    id: t.uuid().primaryKey().defaultRandom(),
    workspaceId: t
      .uuid()
      .notNull()
      .references(() => Workspace.id, { onDelete: "cascade" }),
    name: t.text().notNull(),
    // Container, network and Caddy name on the server.
    slug: t.text().notNull(),
    serverResourceId: t
      .uuid()
      .references(() => CloudResource.id, { onDelete: "set null" }),
    appServerId: t
      .uuid()
      .references(() => AppServer.id, { onDelete: "set null" }),
    sourceMode: t.text({ enum: SOURCE_MODES }).notNull(),
    gitConnectionId: t
      .uuid()
      .references(() => GitConnection.id, { onDelete: "set null" }),
    gitProvider: t.text({ enum: GIT_PROVIDERS }),
    // "owner/repo" on GitHub, "group/project" on GitLab.
    repoFullName: t.text(),
    // The provider's numeric repository ID. It survives renames.
    repoId: t.text(),
    repoCloneUrl: t.text(),
    branch: t.text(),
    // Git apps off: a push to the branch queues nothing. Deploys come only from the UI, MCP or the CI hook.
    // Image apps off: the CI hook only stores the image in pendingImage. deploy_app deploys it.
    deployOnPush: t.boolean().notNull().default(true),
    // The newest image CI sent while deployOnPush was off. Cleared when a deploy of it goes live.
    pendingImage: t.jsonb().$type<PendingImage>(),
    build: t.jsonb().$type<AppBuildSettings>().notNull(),
    port: t.integer().notNull(),
    healthCheckPath: t.text().notNull(),
    // Apps from before auto mode keep the reserved limits they ran with.
    resourceMode: t
      .text({ enum: APP_RESOURCE_MODES })
      .notNull()
      .default("reserved"),
    memoryMb: t.integer().notNull(),
    cpus: t.doublePrecision().notNull(),
    releaseCommand: t.text(),
    // Container path that keeps its files across deploys (a Docker volume per app). Null for none.
    dataPath: t.text(),
    publicPorts: t.jsonb().$type<PublicPort[]>().notNull().default([]),
    status: t.text({ enum: APP_STATUSES }).notNull().default("new"),
    currentDeploymentId: t
      .uuid()
      .references((): AnyPgColumn => Deployment.id, { onDelete: "set null" }),
    // CI mode: POST /api/deploy with this token. Shown once.
    deployTokenHash: t.text(),
    // GitLab project webhook: Dokkr compares the X-Gitlab-Token header with this hash.
    webhookTokenHash: t.text(),
    gitlabHookId: t.text(),
    registryUser: t.text(),
    encryptedRegistryPassword: t.text(),
    // The registry the credentials belong to. Dokkr sends them nowhere else.
    registryHost: t.text(),
    createdAt: t.timestamp({ withTimezone: true }).defaultNow().notNull(),
    updatedAt: t
      .timestamp({ withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
    deletedAt: t.timestamp({ withTimezone: true }),
  }),
  (table) => [
    index("app_workspace_idx").on(table.workspaceId),
    index("app_server_resource_idx").on(table.serverResourceId),
    index("app_repo_idx").on(table.gitConnectionId, table.repoId),
    uniqueIndex("app_slug_idx")
      .on(table.workspaceId, table.slug)
      .where(sql`${table.deletedAt} is null`),
    uniqueIndex("app_deploy_token_idx")
      .on(table.deployTokenHash)
      .where(sql`${table.deployTokenHash} is not null`),
    uniqueIndex("app_webhook_token_idx")
      .on(table.webhookTokenHash)
      .where(sql`${table.webhookTokenHash} is not null`),
  ],
);

// One CI token for several apps of a workspace. The request names the app; the token works only
// for the apps in appIds. Shown once. A revoked token keeps its row for the audit trail.
export const CiDeployToken = pgTable(
  "ci_deploy_token",
  (t) => ({
    id: t.uuid().primaryKey().defaultRandom(),
    workspaceId: t
      .uuid()
      .notNull()
      .references(() => Workspace.id, { onDelete: "cascade" }),
    name: t.text().notNull(),
    tokenHash: t.text().notNull(),
    appIds: t.jsonb().$type<string[]>().notNull(),
    createdAt: t.timestamp({ withTimezone: true }).defaultNow().notNull(),
    lastUsedAt: t.timestamp({ withTimezone: true }),
    revokedAt: t.timestamp({ withTimezone: true }),
  }),
  (table) => [
    index("ci_deploy_token_workspace_idx").on(table.workspaceId),
    uniqueIndex("ci_deploy_token_hash_idx").on(table.tokenHash),
  ],
);

// Values are encrypted. Dokkr returns only the keys.
export const AppEnvVar = pgTable(
  "app_env_var",
  (t) => ({
    id: t.uuid().primaryKey().defaultRandom(),
    appId: t
      .uuid()
      .notNull()
      .references(() => App.id, { onDelete: "cascade" }),
    key: t.text().notNull(),
    encryptedValue: t.text().notNull(),
    createdAt: t.timestamp({ withTimezone: true }).defaultNow().notNull(),
    updatedAt: t
      .timestamp({ withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  }),
  (table) => [uniqueIndex("app_env_var_key_idx").on(table.appId, table.key)],
);

export const AppDomain = pgTable(
  "app_domain",
  (t) => ({
    id: t.uuid().primaryKey().defaultRandom(),
    appId: t
      .uuid()
      .notNull()
      .references(() => App.id, { onDelete: "cascade" }),
    workspaceId: t
      .uuid()
      .notNull()
      .references(() => Workspace.id, { onDelete: "cascade" }),
    domain: t.text().notNull(),
    dnsMode: t.text({ enum: DOMAIN_DNS_MODES }).notNull(),
    zoneResourceId: t
      .uuid()
      .references(() => CloudResource.id, { onDelete: "set null" }),
    // Record sets Dokkr made for this domain. app.remove_domain and app.delete remove only these.
    managedRecords: t
      .jsonb()
      .$type<{ name: string; type: "A" | "AAAA" }[]>()
      .notNull()
      .default([]),
    status: t.text({ enum: APP_DOMAIN_STATUSES }).notNull(),
    statusMessage: t.text(),
    checkedAt: t.timestamp({ withTimezone: true }),
    createdAt: t.timestamp({ withTimezone: true }).defaultNow().notNull(),
  }),
  (table) => [
    // A domain routes to one app across Dokkr.
    uniqueIndex("app_domain_domain_idx").on(table.domain),
    index("app_domain_app_idx").on(table.appId),
  ],
);

export const Deployment = pgTable(
  "deployment",
  (t) => ({
    id: t.uuid().primaryKey().defaultRandom(),
    appId: t
      .uuid()
      .notNull()
      .references((): AnyPgColumn => App.id, { onDelete: "cascade" }),
    workspaceId: t
      .uuid()
      .notNull()
      .references(() => Workspace.id, { onDelete: "cascade" }),
    // 1, 2, 3 … per app.
    number: t.integer().notNull(),
    trigger: t.text({ enum: DEPLOYMENT_TRIGGERS }).notNull(),
    sourceKind: t.text({ enum: SOURCE_MODES }).notNull(),
    branch: t.text(),
    commitSha: t.text(),
    commitMessage: t.text(),
    commitAuthor: t.text(),
    // The image the agent built or pulled and runs, "dokkr/<slug>:<deploymentId>". Rollbacks run it again.
    image: t.text(),
    // Image deploys: the image CI pushed, e.g. ghcr.io/acme/web:3f9a1c2.
    sourceImage: t.text(),
    imageDigest: t.text(),
    // How the image was made and the runtimes in it, e.g. Node 22.12.0. Patching compares them.
    buildKind: t.text({ enum: BUILD_KINDS }),
    runtimes: t.jsonb().$type<RuntimeFact[]>(),
    rollbackOfId: t.uuid(),
    // The webhook delivery that queued it. A replay of the same delivery does nothing.
    deliveryId: t.text(),
    status: t.text({ enum: DEPLOYMENT_STATUSES }).notNull().default("queued"),
    agentCommandId: t.uuid(),
    error: t.text(),
    logBytes: t.integer().notNull().default(0),
    logTruncated: t.boolean().notNull().default(false),
    createdByUserId: t.text(),
    createdAt: t.timestamp({ withTimezone: true }).defaultNow().notNull(),
    startedAt: t.timestamp({ withTimezone: true }),
    finishedAt: t.timestamp({ withTimezone: true }),
  }),
  (table) => [
    uniqueIndex("deployment_number_idx").on(table.appId, table.number),
    uniqueIndex("deployment_delivery_idx")
      .on(table.appId, table.deliveryId)
      .where(sql`${table.deliveryId} is not null`),
    index("deployment_app_status_idx").on(table.appId, table.status),
    index("deployment_workspace_idx").on(
      table.workspaceId,
      table.createdAt.desc(),
    ),
    index("deployment_command_idx").on(table.agentCommandId),
    // Failed deploys across the platform, for the superadmin health view.
    index("deployment_status_finished_idx").on(table.status, table.finishedAt),
  ],
);

// Log batches the agent posts. seq counts batches per deployment; a retried batch is dropped.
export const DeploymentLog = pgTable(
  "deployment_log",
  (t) => ({
    id: t.uuid().primaryKey().defaultRandom(),
    // Insert order across streams. The live log stream resumes after it.
    position: t.bigint({ mode: "number" }).generatedAlwaysAsIdentity(),
    deploymentId: t
      .uuid()
      .notNull()
      .references(() => Deployment.id, { onDelete: "cascade" }),
    stream: t.text({ enum: LOG_STREAMS }).notNull(),
    seq: t.integer().notNull(),
    lines: t.jsonb().$type<string[]>().notNull(),
    createdAt: t.timestamp({ withTimezone: true }).defaultNow().notNull(),
  }),
  (table) => [
    uniqueIndex("deployment_log_seq_idx").on(table.deploymentId, table.seq),
    index("deployment_log_order_idx").on(table.deploymentId, table.position),
  ],
);

// One move of an app to another app server. The driver in app-move.ts advances it phase by
// phase. Every step's result stays here, so a restart of Dokkr or a retry continues it.
export const AppMove = pgTable(
  "app_move",
  (t) => ({
    id: t.uuid().primaryKey().defaultRandom(),
    workspaceId: t
      .uuid()
      .notNull()
      .references(() => Workspace.id, { onDelete: "cascade" }),
    appId: t
      .uuid()
      .notNull()
      .references(() => App.id, { onDelete: "cascade" }),
    // The plan the person approved. Commands the move queues carry it.
    planId: t.uuid().notNull(),
    // The DNS changes after the switch run as this actor.
    actor: t.jsonb().$type<Actor>().notNull(),
    sourceAppServerId: t
      .uuid()
      .references(() => AppServer.id, { onDelete: "set null" }),
    sourceServerResourceId: t
      .uuid()
      .references(() => CloudResource.id, { onDelete: "set null" }),
    targetAppServerId: t
      .uuid()
      .references(() => AppServer.id, { onDelete: "set null" }),
    targetServerResourceId: t
      .uuid()
      .references(() => CloudResource.id, { onDelete: "set null" }),
    status: t.text({ enum: APP_MOVE_STATUSES }).notNull(),
    phase: t.text({ enum: APP_MOVE_PHASES }).notNull(),
    // The planned phases in order, from movePhases.
    phases: t.jsonb().$type<MovePhase[]>().notNull(),
    phaseStartedAt: t.timestamp({ withTimezone: true }).notNull(),
    // Agent commands the current phase waits for.
    waitingFor: t.jsonb().$type<string[]>().notNull().default([]),
    // The live deployment on the old server, and the one the move deploys on the new server.
    sourceDeploymentId: t.uuid(),
    deploymentId: t.uuid(),
    // The app's database on each server. The new one belongs to the app from the deploy phase on.
    sourceDatabaseId: t.uuid(),
    targetDatabaseId: t.uuid(),
    // The move started the new server's shared Postgres. A rollback removes it again.
    createdTargetInstance: t.boolean().notNull().default(false),
    // The app has a persistent folder to copy.
    volume: t.boolean().notNull(),
    // The app ran on the old server and the move stopped it. A rollback starts it again.
    stoppedSource: t.boolean().notNull().default(false),
    // Encrypts the files on their way through Dokkr. Made per move.
    encryptedPassphrase: t.text(),
    // The old server sends its files with this token, the new one fetches them with the other.
    uploadTokenHash: t.text(),
    downloadTokenHash: t.text(),
    databaseBytes: t.bigint({ mode: "number" }),
    volumeBytes: t.bigint({ mode: "number" }),
    error: t.text(),
    createdAt: t.timestamp({ withTimezone: true }).defaultNow().notNull(),
    updatedAt: t
      .timestamp({ withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
    switchedAt: t.timestamp({ withTimezone: true }),
    finishedAt: t.timestamp({ withTimezone: true }),
  }),
  (table) => [
    index("app_move_app_idx").on(table.appId, table.createdAt.desc()),
    // One unfinished move per app.
    uniqueIndex("app_move_open_idx")
      .on(table.appId)
      .where(sql`${table.status} in ('running', 'rolling_back', 'failed')`),
  ],
);
