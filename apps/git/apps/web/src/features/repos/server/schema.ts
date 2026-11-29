import { sql } from "drizzle-orm";
import { user } from "~/features/accounts/server/auth-schema";
import { integrations } from "~/features/integrations/server/schema";
import { primaryKey, table, uniqueIndex } from "~/platform/table";

// A namespace owns repos. Each user has one personal namespace; a workspace is a namespace without a login.
export const namespaces = table(
  "namespaces",
  (t) => ({
    id: t.id(),
    slug: t.text().notNull(),
    kind: t.text({ enum: ["user", "org"] }).notNull(),
    displayName: t.text().default("").notNull(),
    // Set for a personal namespace.
    userId: t
      .text()
      .unique()
      .references(() => user.id, { onDelete: "cascade" }),
    // Suite mode: the Soroi workspace (auth.workspaces.id) that owns this org namespace.
    soroiWorkspaceId: t.text().unique(),
    createdAt: t
      .timestamp()
      .$defaultFn(() => new Date())
      .notNull(),
  }),
  (t) => [uniqueIndex("namespaces_slug").on(sql`lower(${t.slug})`)],
);

export const orgMembers = table(
  "org_members",
  (t) => ({
    namespaceId: t
      .integer()
      .notNull()
      .references(() => namespaces.id, { onDelete: "cascade" }),
    userId: t
      .text()
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    role: t.text({ enum: ["member", "owner"] }).notNull(),
  }),
  (t) => [primaryKey({ columns: [t.namespaceId, t.userId] })],
);

// Repos live on disk by id (data/repos/<id>.git), so a rename never touches the files. Ids are never reused.
export const repos = table(
  "repos",
  (t) => ({
    id: t.id(),
    namespaceId: t
      .integer()
      .notNull()
      .references(() => namespaces.id, { onDelete: "cascade" }),
    name: t.text().notNull(),
    description: t.text().default("").notNull(),
    isPrivate: t.boolean().default(true).notNull(),
    createdAt: t
      .timestamp()
      .$defaultFn(() => new Date())
      .notNull(),
    pushedAt: t.timestamp(),
    // A mirror fetches from mirrorUrl and refuses pushes. Empty means a normal repo.
    mirrorUrl: t.text().default("").notNull(),
    // Sent to the source as an http.extraHeader in git's environment, never written to the repo config.
    mirrorToken: t.text().default("").notNull(),
    mirrorSyncedAt: t.timestamp(),
    mirrorError: t.text().default("").notNull(),
    // A linked repo keeps its code in an original on GitHub or GitLab. PlainGit fetches from it and
    // forwards pushes to it. linkProvider is empty for a repo that is not linked. The token stays in
    // the integration.
    linkIntegrationId: t
      .integer()
      .references(() => integrations.id, { onDelete: "set null" }),
    linkProvider: t
      .text({ enum: ["", "github", "gitlab"] })
      .default("")
      .notNull(),
    // owner/name on GitHub, path_with_namespace on GitLab.
    linkPath: t.text().default("").notNull(),
    // GitLab's project id. It stays the same when the project moves.
    linkProjectId: t.integer().default(0).notNull(),
    linkUrl: t.text().default("").notNull(),
    linkWebUrl: t.text().default("").notNull(),
    linkSyncedAt: t.timestamp(),
    linkError: t.text().default("").notNull(),
    // Merge request numbers count per repo and are never reused.
    nextMrNumber: t.integer().default(1).notNull(),
  }),
  (t) => [
    uniqueIndex("repos_namespace_name").on(
      t.namespaceId,
      sql`lower(${t.name})`,
    ),
  ],
);

export const collaborators = table(
  "collaborators",
  (t) => ({
    repoId: t
      .integer()
      .notNull()
      .references(() => repos.id, { onDelete: "cascade" }),
    userId: t
      .text()
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    role: t.text({ enum: ["read", "write", "admin"] }).notNull(),
  }),
  (t) => [primaryKey({ columns: [t.repoId, t.userId] })],
);
