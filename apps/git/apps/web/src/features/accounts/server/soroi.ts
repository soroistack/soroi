import { bunSql, createAuth, password, RECENT_MS } from "@soroi/auth";
import { sendCookies, tanstackStart } from "@soroi/auth/tanstack";
import {
  appUrl,
  markAppOpened,
  readFirstOpen,
  readPinnedApps,
  suiteOrigins,
} from "@soroi/suite/urls";
import { and, eq, inArray, isNotNull, ne, notInArray, sql } from "drizzle-orm";
import {
  usernameFromClaims,
  validUsername,
} from "~/features/accounts/accounts";
import { user } from "~/features/accounts/server/auth-schema";
import { namespaces, orgMembers } from "~/features/repos/server/schema";
import { db } from "~/platform/db";
import { env, suiteMode } from "~/platform/env";
import { postgresClient } from "~/platform/postgres";

// Suite mode: Soroi Account owns people, sessions and workspaces in the suite's Postgres (schema
// "auth"). Git only reads them. It keeps local copies in `user`, `namespaces` and `org_members`,
// because its own data can sit in SQLite, where a join to auth.* is not possible.

export const accountUrl = (path: string) =>
  appUrl("account", env.SOROI_DOMAIN, path);

function connect() {
  const client = postgresClient(env.SOROI_AUTH_DATABASE_URL, 5);
  const auth = createAuth({
    url: env.PLAINGIT_URL,
    secret: env.SOROI_AUTH_SECRET,
    db: bunSql(client),
    framework: tanstackStart(),
    appName: env.PLAINGIT_NAME,
    methods: [password()],
    // Account sends the auth e-mails.
    email: false,
    cookie: { name: "soroi", domain: env.SOROI_DOMAIN },
    trustedOrigins: suiteOrigins(env.SOROI_DOMAIN),
    pages: {
      signIn: accountUrl("/login"),
      afterSignOut: accountUrl("/login"),
      error: accountUrl("/login"),
      acceptInvite: accountUrl("/invite"),
    },
    workspaces: { roles: ["owner", "admin", "member"] },
    migrate: "manual",
  });
  return { client, auth };
}

let identity: ReturnType<typeof connect> | undefined;

// Opens the connection on first use, so the default mode never loads it.
export function soroi() {
  identity ??= connect();
  return identity;
}

/** The Soroi user and active workspace of a browser session, or null when signed out. */
export async function soroiSession(headers: Headers) {
  const api = soroi().auth.withRequest(
    new Request(env.PLAINGIT_URL, { headers }),
  );
  const found = await api.session();
  // A read can renew the shared session. The new cookie must go out with this response.
  sendCookies(api.headers);
  return found
    ? {
        userId: found.user.id,
        workspaceId: found.session.workspaceId,
        recentSignIn: Date.now() - (found.reauthAt?.getTime() ?? 0) < RECENT_MS,
      }
    : null;
}

const identityDatabase = {
  query: async (text: string, values: unknown[]) => ({
    rows: await soroi().client.unsafe(text, values),
  }),
};

/** The apps the person pinned in Soroi Account. */
export const soroiPinnedApps = (userId: string) =>
  readPinnedApps(identityDatabase, userId);

export const soroiFirstOpen = (userId: string) =>
  readFirstOpen(identityDatabase, userId, "git");

export const markGitOpened = (userId: string) =>
  markAppOpened(identityDatabase, userId, "git");

export async function queueAccessNotice(
  userId: string,
  kind: "git_token" | "ssh_key" | "runner",
  name: string,
) {
  if (!suiteMode) return;
  try {
    await identityDatabase.query(
      "select auth.queue_access_notice($1::uuid, $2, $3)",
      [userId, kind, name],
    );
  } catch (error) {
    console.error("access notice", error);
  }
}

const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

interface MemberRow {
  workspaceId: string;
  workspaceName: string;
  userId: string;
  role: string;
  email: string;
  name: string | null;
}

// Soroi owners and admins manage the workspace, so both are Git owners.
const gitRole = (role: string) =>
  role === "owner" || role === "admin"
    ? ("owner" as const)
    : ("member" as const);

function slugBase(name: string, fallback: string) {
  const slug = name
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 30)
    .replace(/-+$/, "");
  return validUsername(slug) ? slug : fallback;
}

async function freeName(
  base: string,
  taken: (name: string) => Promise<boolean>,
) {
  for (let i = 1; i <= 100; i++) {
    const name = i === 1 ? base : `${base}-${i}`;
    if (validUsername(name) && !(await taken(name))) return name;
  }
  return `${base}-${crypto.randomUUID().slice(0, 8)}`;
}

const usernameTaken = async (name: string) =>
  (await db.select({ id: user.id }).from(user).where(eq(user.username, name)))
    .length > 0;

const slugTaken = async (slug: string) =>
  (
    await db
      .select({ id: namespaces.id })
      .from(namespaces)
      .where(eq(sql`lower(${namespaces.slug})`, slug))
  ).length > 0;

interface LocalUser {
  id: string;
  email: string;
  name: string;
  isAdmin: boolean;
  username: string | null;
}

// E-mails are unique here, and in Soroi an address can move to another account. The old row gives it
// up and gets its new one at that person's next sync.
const releaseEmail = (email: string, newOwnerId: string) =>
  db
    .update(user)
    .set({ email: sql`${user.id} || '@moved.invalid'` })
    .where(and(eq(user.email, email), ne(user.id, newOwnerId)));

// Copies a Soroi user into the local user table. The id stays the Soroi uuid, so tokens, keys
// and authorship keep pointing at the same person. The username is made once and never changes.
async function upsertLocalUser(
  person: { id: string; email: string; name: string | null },
  local: LocalUser | undefined,
) {
  const email = person.email.toLowerCase();
  const isAdmin = env.SOROI_GIT_ADMINS.includes(email);
  const soroiName = person.name?.trim() ? person.name.trim() : null;
  if (local) {
    const name = soroiName ?? local.username ?? email;
    if (
      local.email !== email ||
      local.name !== name ||
      local.isAdmin !== isAdmin
    ) {
      await releaseEmail(email, person.id);
      await db
        .update(user)
        .set({ email, name, isAdmin })
        .where(eq(user.id, person.id));
    }
    return;
  }
  await releaseEmail(email, person.id);
  const username = await freeName(usernameFromClaims("", email), usernameTaken);
  await db
    .insert(user)
    .values({
      id: person.id,
      email,
      name: soroiName ?? username,
      emailVerified: true,
      username,
      displayUsername: username,
      isAdmin,
    })
    .onConflictDoNothing();
}

// Finds or makes the org namespace of a Soroi workspace. A rename in Soroi changes the display
// name only, so the slug and the clone URLs stay.
async function workspaceNamespace(workspaceId: string, name: string) {
  const find = async () =>
    (
      await db
        .select({ id: namespaces.id, displayName: namespaces.displayName })
        .from(namespaces)
        .where(eq(namespaces.soroiWorkspaceId, workspaceId))
        .limit(1)
    )[0];
  const found = await find();
  if (found) {
    if (found.displayName !== name)
      await db
        .update(namespaces)
        .set({ displayName: name })
        .where(eq(namespaces.id, found.id));
    return found.id;
  }
  const slug = await freeName(slugBase(name, "workspace"), slugTaken);
  await db
    .insert(namespaces)
    .values({
      slug,
      kind: "org",
      displayName: name,
      soroiWorkspaceId: workspaceId,
    })
    .onConflictDoNothing();
  const made = await find();
  if (!made) throw new Error("The workspace namespace is missing.");
  return made.id;
}

async function syncMembers(namespaceId: number, rows: MemberRow[]) {
  const wanted = new Map(rows.map((r) => [r.userId, gitRole(r.role)]));
  const current = await db
    .select({ userId: orgMembers.userId, role: orgMembers.role })
    .from(orgMembers)
    .where(eq(orgMembers.namespaceId, namespaceId));
  const gone = current
    .filter((c) => !wanted.has(c.userId))
    .map((c) => c.userId);
  if (gone.length > 0)
    await db
      .delete(orgMembers)
      .where(
        and(
          eq(orgMembers.namespaceId, namespaceId),
          inArray(orgMembers.userId, gone),
        ),
      );
  const have = new Map(current.map((c) => [c.userId, c.role]));
  for (const [userId, role] of wanted) {
    if (have.get(userId) === role) continue;
    await db
      .insert(orgMembers)
      .values({ namespaceId, userId, role })
      .onConflictDoUpdate({
        target: [orgMembers.namespaceId, orgMembers.userId],
        set: { role },
      });
  }
}

// Copies one person and every workspace they belong to (with all its members) from Soroi.
// It also drops their access to workspaces they left. Returns false when the Soroi account is gone.
async function syncNow(userId: string) {
  if (!uuidPattern.test(userId)) return false;
  const { client } = soroi();
  const [person] = (await client`
    select id::text, email, name from auth.users where id = ${userId}::uuid
  `) as { id: string; email: string; name: string | null }[];
  if (!person) {
    await db.delete(orgMembers).where(eq(orgMembers.userId, userId));
    return false;
  }
  const rows = (await client`
    select m.workspace_id::text as "workspaceId", w.name as "workspaceName",
      m.user_id::text as "userId", m.role, u.email, u.name
    from auth.members m
    join auth.workspaces w on w.id = m.workspace_id
    join auth.users u on u.id = m.user_id
    where m.workspace_id in (
      select workspace_id from auth.members where user_id = ${userId}::uuid
    )
  `) as MemberRow[];

  const people = new Map<
    string,
    { id: string; email: string; name: string | null }
  >([[person.id, person]]);
  for (const r of rows)
    people.set(r.userId, { id: r.userId, email: r.email, name: r.name });
  const locals = await db
    .select({
      id: user.id,
      email: user.email,
      name: user.name,
      isAdmin: user.isAdmin,
      username: user.username,
    })
    .from(user)
    .where(inArray(user.id, [...people.keys()]));
  const localById = new Map(locals.map((l) => [l.id, l]));
  for (const p of people.values())
    await upsertLocalUser(p, localById.get(p.id));

  const byWorkspace = new Map<string, MemberRow[]>();
  for (const r of rows)
    byWorkspace.set(r.workspaceId, [
      ...(byWorkspace.get(r.workspaceId) ?? []),
      r,
    ]);
  const kept: number[] = [];
  for (const [workspaceId, members] of byWorkspace) {
    const namespaceId = await workspaceNamespace(
      workspaceId,
      members[0]?.workspaceName ?? "",
    );
    kept.push(namespaceId);
    await syncMembers(namespaceId, members);
  }
  const left = db
    .select({ id: namespaces.id })
    .from(namespaces)
    .where(
      and(
        isNotNull(namespaces.soroiWorkspaceId),
        kept.length > 0 ? notInArray(namespaces.id, kept) : undefined,
      ),
    );
  await db
    .delete(orgMembers)
    .where(
      and(eq(orgMembers.userId, userId), inArray(orgMembers.namespaceId, left)),
    );
  return true;
}

const syncedAt = new Map<string, number>();
const running = new Map<string, Promise<boolean>>();

// Page loads sync at most every 30 seconds. Git and API calls pass maxAge 0, so a person who left
// a workspace loses push access at once. Calls for one person share one run.
export function syncSoroiUser(userId: string, maxAge: number) {
  const at = syncedAt.get(userId);
  if (at !== undefined && Date.now() - at < maxAge)
    return Promise.resolve(true);
  const pending = running.get(userId);
  if (pending) return pending;
  const run = syncNow(userId)
    .then((exists) => {
      if (exists) syncedAt.set(userId, Date.now());
      else syncedAt.delete(userId);
      return exists;
    })
    .finally(() => running.delete(userId));
  running.set(userId, run);
  return run;
}

// The Git slug of a Soroi workspace the person belongs to. A workspace made in Account a moment
// ago has no copy here yet, so a miss syncs the person again before it gives up.
export async function soroiWorkspaceSlug(userId: string, workspaceId: string) {
  const find = async () =>
    (
      await db
        .select({ slug: namespaces.slug })
        .from(namespaces)
        .innerJoin(orgMembers, eq(orgMembers.namespaceId, namespaces.id))
        .where(
          and(
            eq(namespaces.soroiWorkspaceId, workspaceId),
            eq(orgMembers.userId, userId),
          ),
        )
        .limit(1)
    )[0]?.slug ?? null;
  const found = await find();
  if (found) return found;
  await syncSoroiUser(userId, 0);
  return find();
}

/** The e-mail a person picked in Account for a namespace's Soroi workspace, or null when they picked none. */
export async function pickedEmail(namespaceId: number, userId: string) {
  const [row] = await db
    .select({ workspaceId: namespaces.soroiWorkspaceId })
    .from(namespaces)
    .where(eq(namespaces.id, namespaceId))
    .limit(1);
  if (!row?.workspaceId) return null;
  const { client } = soroi();
  const [member] = (await client`
    select to_jsonb(m)->>'email' as email from auth.members m
    where m.workspace_id = ${row.workspaceId}::uuid and m.user_id = ${userId}::uuid
  `) as { email: string | null }[];
  return member?.email ?? null;
}

/** The Soroi workspace id of a Git workspace slug, or null for a namespace made in Git. */
export async function soroiWorkspaceIdOf(slug: string) {
  const [row] = await db
    .select({ id: namespaces.soroiWorkspaceId })
    .from(namespaces)
    .where(eq(sql`lower(${namespaces.slug})`, slug.toLowerCase()))
    .limit(1);
  return row?.id ?? null;
}
