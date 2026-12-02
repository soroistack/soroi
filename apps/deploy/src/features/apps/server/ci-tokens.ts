import type { AuditActor } from "~/features/audit/server/service";
import type { DbOrTx } from "~/platform/db";
import { TRPCError } from "@trpc/server";
import { and, asc, desc, eq, inArray, isNull } from "drizzle-orm";
import { App, CiDeployToken } from "~/features/apps/server/schema";
import { appNotFound } from "~/features/apps/server/service";
import { recordEvent } from "~/features/audit/server/service";
import { generateToken, hashToken } from "~/platform/encryption";

const TOKEN_PREFIX = "odw";

type TokenRow = typeof CiDeployToken.$inferSelect;

// The workspace's apps that a token can name, image apps first, as the UI's default scope.
async function workspaceApps(db: DbOrTx, workspaceId: string) {
  return db
    .select({
      id: App.id,
      name: App.name,
      slug: App.slug,
      sourceMode: App.sourceMode,
    })
    .from(App)
    .where(and(eq(App.workspaceId, workspaceId), isNull(App.deletedAt)))
    .orderBy(asc(App.name));
}

// Every app must be a live app of this workspace. Another workspace's app is NOT_FOUND.
async function requireScope(db: DbOrTx, workspaceId: string, appIds: string[]) {
  const unique = [...new Set(appIds)];
  const rows = await db
    .select({ id: App.id, slug: App.slug })
    .from(App)
    .where(
      and(
        eq(App.workspaceId, workspaceId),
        inArray(App.id, unique),
        isNull(App.deletedAt),
      ),
    );
  if (rows.length !== unique.length) throw appNotFound();
  return rows;
}

async function requireActiveToken(
  db: DbOrTx,
  workspaceId: string,
  tokenId: string,
) {
  const [row] = await db
    .select()
    .from(CiDeployToken)
    .where(
      and(
        eq(CiDeployToken.id, tokenId),
        eq(CiDeployToken.workspaceId, workspaceId),
        isNull(CiDeployToken.revokedAt),
      ),
    );
  if (!row)
    throw new TRPCError({ code: "NOT_FOUND", message: "Token not found." });
  return row;
}

function tokenSubject(row: Pick<TokenRow, "id" | "name">) {
  return { type: "ci_token" as const, id: row.id, label: row.name };
}

export async function listCiTokens(db: DbOrTx, workspaceId: string) {
  const [rows, apps] = await Promise.all([
    db
      .select({
        id: CiDeployToken.id,
        name: CiDeployToken.name,
        appIds: CiDeployToken.appIds,
        createdAt: CiDeployToken.createdAt,
        lastUsedAt: CiDeployToken.lastUsedAt,
      })
      .from(CiDeployToken)
      .where(
        and(
          eq(CiDeployToken.workspaceId, workspaceId),
          isNull(CiDeployToken.revokedAt),
        ),
      )
      .orderBy(desc(CiDeployToken.createdAt)),
    workspaceApps(db, workspaceId),
  ]);
  const live = new Set(apps.map((app) => app.id));
  return {
    // Deleted apps drop out of the scope shown. A new app with the same slug is never in it.
    tokens: rows.map((row) => ({
      ...row,
      appIds: row.appIds.filter((id) => live.has(id)),
    })),
    apps,
  };
}

// A new workspace CI token. Shown once; Dokkr keeps only its hash.
export async function createCiToken(
  db: DbOrTx,
  args: {
    workspaceId: string;
    actor: AuditActor;
    name: string;
    appIds: string[];
  },
) {
  const scope = await requireScope(db, args.workspaceId, args.appIds);
  const token = generateToken(TOKEN_PREFIX);
  const [row] = await db
    .insert(CiDeployToken)
    .values({
      workspaceId: args.workspaceId,
      name: args.name,
      tokenHash: hashToken(token),
      appIds: scope.map((app) => app.id),
    })
    .returning({ id: CiDeployToken.id, name: CiDeployToken.name });
  if (!row) throw new Error("CI token insert returned no row.");
  await recordEvent(db, {
    workspaceId: args.workspaceId,
    actor: args.actor,
    type: "app.ci_token_created",
    subject: tokenSubject(row),
    details: { apps: scope.map((app) => app.slug) },
  });
  return { id: row.id, token };
}

export async function setCiTokenApps(
  db: DbOrTx,
  args: {
    workspaceId: string;
    actor: AuditActor;
    tokenId: string;
    appIds: string[];
  },
) {
  const row = await requireActiveToken(db, args.workspaceId, args.tokenId);
  const scope = await requireScope(db, args.workspaceId, args.appIds);
  await db
    .update(CiDeployToken)
    .set({ appIds: scope.map((app) => app.id) })
    .where(eq(CiDeployToken.id, row.id));
  await recordEvent(db, {
    workspaceId: args.workspaceId,
    actor: args.actor,
    type: "app.ci_token_apps_changed",
    subject: tokenSubject(row),
    details: { apps: scope.map((app) => app.slug) },
  });
}

export async function revokeCiToken(
  db: DbOrTx,
  args: { workspaceId: string; actor: AuditActor; tokenId: string },
) {
  const row = await requireActiveToken(db, args.workspaceId, args.tokenId);
  await db
    .update(CiDeployToken)
    .set({ revokedAt: new Date() })
    .where(eq(CiDeployToken.id, row.id));
  await recordEvent(db, {
    workspaceId: args.workspaceId,
    actor: args.actor,
    type: "app.ci_token_revoked",
    subject: tokenSubject(row),
  });
}
