import { randomUUID } from "node:crypto";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import type { DbOrTx } from "~/platform/db";
import { redirectUriProblem } from "@soroi/auth";
import { and, eq, sql } from "drizzle-orm";
import {
  IdentityMember,
  IdentityUser,
  IdentityWorkspace,
} from "~/features/accounts/server/identity-tables";
import {
  oauthAccessToken,
  oauthApplication,
  user as legacyUser,
} from "~/features/accounts/server/legacy-auth-schema";
import { OauthClient, OauthToken } from "~/features/mcp/server/schema";
import { Workspace } from "~/features/workspaces/server/schema";
import { hashToken } from "~/platform/encryption";

// The one-time move of Dokkr's better-auth people onto Soroi Account (docs/plans/deploy-central-login.md,
// production switch step 5). It runs after migration 1, which dropped workspace_member, so every Deploy
// workspace gets the given owner. Passwords and sessions do not move: the owner signs in to Account.

// Every Deploy column that holds a user id. Old better-auth ids become Soroi ids.
export const USER_ID_COLUMNS = [
  ["app_database_reveal", "user_id"],
  ["assistant_conversation", "user_id"],
  ["assistant_usage", "user_id"],
  ["audit_event", "actor_id"],
  ["database_credential_reveal", "user_id"],
  ["deployment", "created_by_user_id"],
  ["domain_setting", "updated_by"],
  ["domain_spend_cap", "updated_by"],
  ["git_connection", "created_by_user_id"],
  ["mcp_grant", "user_id"],
  ["operation_plan", "approved_by"],
  ["operation_plan", "rejected_by"],
  ["server_stock_wait", "user_id"],
  ["storage_box_secret", "user_id"],
  ["vulnerability_visit", "user_id"],
  ["workspace_quota_override", "updated_by"],
] as const;

// jsonb columns with an Actor ({ userId }) in them.
export const ACTOR_COLUMNS = [
  ["operation_plan", "actor"],
  ["app_move", "actor"],
] as const;

export interface ImportReport {
  ownerEmail: string;
  people: { email: string; from: string; to: string; created: boolean }[];
  workspaces: { id: string; name: string; created: boolean }[];
  rowsRemapped: Record<string, number>;
  oauthClients: number;
  // Clients with a redirect address that could run a script. They are not copied.
  refusedClients: { clientId: string; name: string | null; problem: string }[];
  oauthTokens: number;
  applied: boolean;
}

export type ImportResult =
  | { ok: true; report: ImportReport }
  | {
      ok: false;
      reason: "no_people" | "owner_unknown" | "unverified_account";
      message: string;
    };

// Thrown inside both transactions on a dry run, so neither database keeps a change.
const DRY_RUN = Symbol("dry run");

// Thrown with the message for the person who runs the import.
const UNVERIFIED = "unverified_account";

type IdentityDb =
  | NodePgDatabase
  | Parameters<Parameters<NodePgDatabase["transaction"]>[0]>[0];

export async function importSoroiIdentity(
  deploy: DbOrTx,
  identity: IdentityDb,
  options: { ownerEmail?: string; apply: boolean; now?: Date },
): Promise<ImportResult> {
  const legacy = await deploy
    .select({
      id: legacyUser.id,
      name: legacyUser.name,
      email: legacyUser.email,
      emailVerified: legacyUser.emailVerified,
      createdAt: legacyUser.createdAt,
    })
    .from(legacyUser);
  if (legacy.length === 0) {
    return {
      ok: false,
      reason: "no_people",
      message: "No better-auth users to import.",
    };
  }
  const [onlyPerson] = legacy;
  const ownerEmail = (
    options.ownerEmail ?? (legacy.length === 1 ? onlyPerson?.email : undefined)
  )?.toLowerCase();
  const owner = legacy.find(
    (person) => person.email.toLowerCase() === ownerEmail,
  );
  if (!ownerEmail || !owner) {
    return {
      ok: false,
      reason: "owner_unknown",
      message: `Pass --owner with one of: ${legacy.map((person) => person.email).join(", ")}.`,
    };
  }
  const now = options.now ?? new Date();
  const holder: { report: ImportReport | null } = { report: null };

  try {
    await identity.transaction(async (itx) => {
      await deploy.transaction(async (tx) => {
        const report = await importInTransactions(tx, itx, {
          legacy,
          owner,
          ownerEmail,
          now,
        });
        holder.report = { ...report, applied: options.apply };
        if (!options.apply) throw DRY_RUN;
      });
    });
  } catch (error) {
    if (error instanceof Error && error.name === UNVERIFIED) {
      return {
        ok: false,
        reason: UNVERIFIED,
        message: error.message,
      };
    }
    if (error !== DRY_RUN) throw error;
  }
  if (!holder.report) throw new Error("The import made no report.");
  return { ok: true, report: holder.report };
}

async function importInTransactions(
  tx: DbOrTx,
  itx: IdentityDb,
  input: {
    legacy: {
      id: string;
      name: string;
      email: string;
      emailVerified: boolean;
      createdAt: Date;
    }[];
    owner: { id: string };
    ownerEmail: string;
    now: Date;
  },
): Promise<ImportReport> {
  const people: ImportReport["people"] = [];
  const idMap = new Map<string, string>();
  for (const person of input.legacy) {
    const email = person.email.toLowerCase();
    const [existing] = await itx
      .select({
        id: IdentityUser.id,
        emailVerifiedAt: IdentityUser.emailVerifiedAt,
      })
      .from(IdentityUser)
      .where(eq(IdentityUser.email, email));
    // Anyone could have signed up with this e-mail, so an unverified side proves nothing.
    if (existing && !(existing.emailVerifiedAt && person.emailVerified)) {
      throw Object.assign(
        new Error(
          `${email} exists in Soroi and in Dokkr, but not verified in both. Verify it (sign in with Google) or delete the Soroi user first.`,
        ),
        { name: UNVERIFIED },
      );
    }
    const to = existing?.id ?? randomUUID();
    if (!existing) {
      await itx.insert(IdentityUser).values({
        id: to,
        email,
        name: person.name || null,
        emailVerifiedAt: person.emailVerified ? person.createdAt : null,
        createdAt: person.createdAt,
      });
    }
    idMap.set(person.id, to);
    people.push({ email, from: person.id, to, created: !existing });
  }
  const ownerId = idMap.get(input.owner.id);
  if (!ownerId) throw new Error("The owner has no Soroi id.");

  // Each Deploy workspace becomes the Soroi workspace with the same id, owned by the owner.
  const workspaces: ImportReport["workspaces"] = [];
  const rows = await tx
    .select({ id: Workspace.id, name: Workspace.name })
    .from(Workspace);
  for (const row of rows) {
    const [existing] = await itx
      .select({ id: IdentityWorkspace.id })
      .from(IdentityWorkspace)
      .where(eq(IdentityWorkspace.id, row.id));
    if (!existing) {
      await itx
        .insert(IdentityWorkspace)
        .values({ id: row.id, name: row.name, createdAt: input.now });
    }
    const [member] = await itx
      .select({ role: IdentityMember.role })
      .from(IdentityMember)
      .where(
        and(
          eq(IdentityMember.workspaceId, row.id),
          eq(IdentityMember.userId, ownerId),
        ),
      );
    if (!member) {
      await itx.insert(IdentityMember).values({
        workspaceId: row.id,
        userId: ownerId,
        role: "owner",
        createdAt: input.now,
      });
    }
    workspaces.push({ id: row.id, name: row.name, created: !existing });
  }

  const rowsRemapped: Record<string, number> = {};
  for (const [from, to] of idMap) {
    if (from === to) continue;
    for (const [table, column] of USER_ID_COLUMNS) {
      const result = await tx.execute(
        sql`update ${sql.identifier(table)} set ${sql.identifier(column)} = ${to} where ${sql.identifier(column)} = ${from}`,
      );
      const key = `${table}.${column}`;
      rowsRemapped[key] = (rowsRemapped[key] ?? 0) + (result.rowCount ?? 0);
    }
    for (const [table, column] of ACTOR_COLUMNS) {
      const result = await tx.execute(
        sql`update ${sql.identifier(table)} set ${sql.identifier(column)} = jsonb_set(${sql.identifier(column)}, '{userId}', to_jsonb(${to}::text)) where ${sql.identifier(column)}->>'userId' = ${from}`,
      );
      const key = `${table}.${column}.userId`;
      rowsRemapped[key] = (rowsRemapped[key] ?? 0) + (result.rowCount ?? 0);
    }
  }

  // Agents keep working: their clients and still-refreshable tokens (sha256 hashes) move over.
  const clients = await tx.select().from(oauthApplication);
  let oauthClients = 0;
  const refusedClients: ImportReport["refusedClients"] = [];
  const movedClients = new Set<string>();
  for (const client of clients) {
    if (!client.clientId || client.disabled) continue;
    const redirectUris = (client.redirectUrls ?? "")
      .split(",")
      .map((uri) => uri.trim())
      .filter(Boolean);
    const problem = redirectUris.map(redirectUriProblem).find(Boolean);
    if (problem || redirectUris.length === 0) {
      refusedClients.push({
        clientId: client.clientId,
        name: client.name,
        problem: problem ?? "is missing",
      });
      continue;
    }
    movedClients.add(client.clientId);
    const inserted = await tx
      .insert(OauthClient)
      .values({
        clientId: client.clientId,
        clientSecretHash: client.clientSecret
          ? hashToken(client.clientSecret)
          : null,
        name: client.name,
        redirectUris,
        createdAt: client.createdAt ?? input.now,
      })
      .onConflictDoNothing()
      .returning({ clientId: OauthClient.clientId });
    oauthClients += inserted.length;
  }
  const tokens = await tx.select().from(oauthAccessToken);
  let oauthTokens = 0;
  for (const token of tokens) {
    const userId = token.userId ? idMap.get(token.userId) : undefined;
    if (
      !token.accessToken ||
      !token.clientId ||
      !movedClients.has(token.clientId) ||
      !userId ||
      !token.accessTokenExpiresAt ||
      !token.refreshTokenExpiresAt ||
      token.refreshTokenExpiresAt.getTime() <= input.now.getTime()
    ) {
      continue;
    }
    const inserted = await tx
      .insert(OauthToken)
      .values({
        accessTokenHash: token.accessToken,
        refreshTokenHash: token.refreshToken,
        clientId: token.clientId,
        userId,
        scope: token.scopes ?? "",
        accessExpiresAt: token.accessTokenExpiresAt,
        refreshExpiresAt: token.refreshTokenExpiresAt,
        createdAt: token.createdAt ?? input.now,
      })
      .onConflictDoNothing()
      .returning({ id: OauthToken.id });
    oauthTokens += inserted.length;
  }

  return {
    ownerEmail: input.ownerEmail,
    people,
    workspaces,
    rowsRemapped,
    oauthClients,
    refusedClients,
    oauthTokens,
    applied: false,
  };
}
