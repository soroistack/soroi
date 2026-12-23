import {
  and,
  asc,
  count,
  eq,
  gte,
  ilike,
  inArray,
  isNotNull,
} from "drizzle-orm";
import {
  identityConnection,
  identityDb,
} from "~/features/accounts/server/identity-db";
import {
  IdentityMember,
  IdentityUser,
  IdentityWorkspace,
} from "~/features/accounts/server/identity-tables";
import { SUPERADMIN_EMAIL } from "~/features/accounts/server/superadmin";

// Reads of Soroi Account's people and workspaces. Every function queries the identity database.

// Raw SQL on Account's database, for the SDK keys in schema "keys". Account owns those tables;
// Deploy may change them (Account grants it).
export async function identityQuery<Row extends object>(
  sql: string,
  params: unknown[],
) {
  return (await identityConnection()).pool.query<Row>(sql, params);
}

const DAY_MS = 86_400_000;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Soroi ids are uuids. Rows from before the switch may still hold old text ids, which match nobody.
function soroiIds(ids: Iterable<string | null | undefined>) {
  return [
    ...new Set([...ids].filter((id): id is string => !!id && UUID.test(id))),
  ];
}

export function isSoroiId(id: string) {
  return UUID.test(id);
}

const userColumns = {
  id: IdentityUser.id,
  email: IdentityUser.email,
  name: IdentityUser.name,
  emailVerifiedAt: IdentityUser.emailVerifiedAt,
};

export async function getUsers(userIds: string[]) {
  const ids = soroiIds(userIds);
  if (ids.length === 0)
    return new Map<string, { email: string; name: string }>();
  const db = await identityDb();
  const rows = await db
    .select(userColumns)
    .from(IdentityUser)
    .where(inArray(IdentityUser.id, ids));
  return new Map(
    rows.map((row) => [
      row.id,
      { email: row.email, name: row.name ?? row.email },
    ]),
  );
}

export async function getUserEmails(userIds: string[]) {
  const users = await getUsers(userIds);
  return new Map([...users].map(([id, user]) => [id, user.email]));
}

export async function findUserByEmail(email: string) {
  const db = await identityDb();
  const [row] = await db
    .select(userColumns)
    .from(IdentityUser)
    .where(eq(IdentityUser.email, email.trim().toLowerCase()));
  return row ?? null;
}

function utcDay(at: Date) {
  return at.toISOString().slice(0, 10);
}

// Superadmin view: all Soroi users and the sign-ups of the last 30 UTC days, oldest day first.
export async function signupStats(now = new Date()) {
  const today = Date.UTC(
    now.getUTCFullYear(),
    now.getUTCMonth(),
    now.getUTCDate(),
  );
  const days = Array.from({ length: 30 }, (_, index) =>
    utcDay(new Date(today - (29 - index) * DAY_MS)),
  );
  const db = await identityDb();
  const [totalRow] = await db.select({ total: count() }).from(IdentityUser);
  const recent = await db
    .select({ createdAt: IdentityUser.createdAt })
    .from(IdentityUser)
    .where(gte(IdentityUser.createdAt, new Date(today - 29 * DAY_MS)));
  const byDay = new Map<string, number>();
  for (const row of recent) {
    const day = utcDay(row.createdAt);
    byDay.set(day, (byDay.get(day) ?? 0) + 1);
  }
  const daily = days.map((entry) => byDay.get(entry) ?? 0);
  return {
    total: totalRow?.total ?? 0,
    last7Days: daily.slice(-7).reduce((sum, value) => sum + value, 0),
    last30Days: daily.reduce((sum, value) => sum + value, 0),
    daily,
  };
}

// Unlike superadminAccess, any sign-in method counts: callers only show read-only facts.
export function isPlatformOwner(user: {
  email: string;
  emailVerified: boolean;
}) {
  return user.emailVerified && user.email.toLowerCase() === SUPERADMIN_EMAIL;
}

export async function includesPlatformOwner(userIds: string[]) {
  const ids = soroiIds(userIds);
  if (ids.length === 0) return false;
  const db = await identityDb();
  const rows = await db
    .select({ id: IdentityUser.id })
    .from(IdentityUser)
    .where(
      and(
        inArray(IdentityUser.id, ids),
        eq(IdentityUser.email, SUPERADMIN_EMAIL),
        isNotNull(IdentityUser.emailVerifiedAt),
      ),
    );
  return rows.length > 0;
}

// True when the verified platform owner owns the workspace.
export async function ownerOwnsWorkspace(workspaceId: string) {
  const db = await identityDb();
  const rows = await db
    .select({ id: IdentityUser.id })
    .from(IdentityMember)
    .innerJoin(IdentityUser, eq(IdentityUser.id, IdentityMember.userId))
    .where(
      and(
        eq(IdentityMember.workspaceId, workspaceId),
        eq(IdentityMember.role, "owner"),
        eq(IdentityUser.email, SUPERADMIN_EMAIL),
        isNotNull(IdentityUser.emailVerifiedAt),
      ),
    );
  return rows.length > 0;
}

const membershipColumns = {
  workspaceId: IdentityMember.workspaceId,
  workspaceName: IdentityWorkspace.name,
  role: IdentityMember.role,
  createdAt: IdentityMember.createdAt,
};

// The person's role in the Soroi workspace, or null when they are not a member.
export async function membershipOf(userId: string, workspaceId: string) {
  if (!isSoroiId(userId) || !isSoroiId(workspaceId)) return null;
  const db = await identityDb();
  const [row] = await db
    .select(membershipColumns)
    .from(IdentityMember)
    .innerJoin(
      IdentityWorkspace,
      eq(IdentityWorkspace.id, IdentityMember.workspaceId),
    )
    .where(
      and(
        eq(IdentityMember.userId, userId),
        eq(IdentityMember.workspaceId, workspaceId),
      ),
    );
  return row ?? null;
}

// Every Soroi workspace the person belongs to, oldest membership first.
export async function membershipsOf(userId: string) {
  if (!isSoroiId(userId)) return [];
  const db = await identityDb();
  return db
    .select(membershipColumns)
    .from(IdentityMember)
    .innerJoin(
      IdentityWorkspace,
      eq(IdentityWorkspace.id, IdentityMember.workspaceId),
    )
    .where(eq(IdentityMember.userId, userId))
    .orderBy(asc(IdentityMember.createdAt));
}

export async function membersOf(workspaceId: string) {
  if (!isSoroiId(workspaceId)) return [];
  const db = await identityDb();
  return db
    .select({
      userId: IdentityMember.userId,
      role: IdentityMember.role,
      createdAt: IdentityMember.createdAt,
    })
    .from(IdentityMember)
    .where(eq(IdentityMember.workspaceId, workspaceId))
    .orderBy(asc(IdentityMember.createdAt));
}

// The first owner of each workspace, with their e-mail.
export async function ownersOf(workspaceIds: string[]) {
  const ids = soroiIds(workspaceIds);
  const owners = new Map<string, { userId: string; email: string }>();
  if (ids.length === 0) return owners;
  const db = await identityDb();
  const rows = await db
    .select({
      workspaceId: IdentityMember.workspaceId,
      userId: IdentityMember.userId,
      email: IdentityUser.email,
    })
    .from(IdentityMember)
    .innerJoin(IdentityUser, eq(IdentityUser.id, IdentityMember.userId))
    .where(
      and(
        inArray(IdentityMember.workspaceId, ids),
        eq(IdentityMember.role, "owner"),
      ),
    )
    .orderBy(asc(IdentityMember.createdAt));
  for (const row of rows) {
    if (!owners.has(row.workspaceId))
      owners.set(row.workspaceId, { userId: row.userId, email: row.email });
  }
  return owners;
}

// Workspaces whose owner's e-mail matches the ILIKE pattern. For the superadmin search.
export async function workspacesOwnedByEmail(pattern: string) {
  const db = await identityDb();
  const rows = await db
    .select({ workspaceId: IdentityMember.workspaceId })
    .from(IdentityMember)
    .innerJoin(IdentityUser, eq(IdentityUser.id, IdentityMember.userId))
    .where(
      and(eq(IdentityMember.role, "owner"), ilike(IdentityUser.email, pattern)),
    );
  return rows.map((row) => row.workspaceId);
}

export async function getIdentityWorkspace(workspaceId: string) {
  if (!isSoroiId(workspaceId)) return null;
  const db = await identityDb();
  const [row] = await db
    .select({ id: IdentityWorkspace.id, name: IdentityWorkspace.name })
    .from(IdentityWorkspace)
    .where(eq(IdentityWorkspace.id, workspaceId));
  return row ?? null;
}

export async function findIdentityWorkspacesByName(name: string) {
  const db = await identityDb();
  return db
    .select({ id: IdentityWorkspace.id, name: IdentityWorkspace.name })
    .from(IdentityWorkspace)
    .where(eq(IdentityWorkspace.name, name));
}
