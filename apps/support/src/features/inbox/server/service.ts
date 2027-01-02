import { randomBytes } from "node:crypto";
import type { InboxRow } from "~/features/inbox/server/schema";
import type { DbOrTx } from "~/platform/db";
import { TRPCError } from "@trpc/server";
import { and, eq, ne } from "drizzle-orm";
import { inbox } from "~/features/inbox/server/schema";
import { authWorkspace } from "~/features/members/server/auth-tables";
import { env } from "~/platform/env";

export const EMAIL_NAME_PATTERN = /^[a-z0-9][a-z0-9-]{1,39}$/;

const RESERVED_EMAIL_NAMES = new Set([
  "admin",
  "administrator",
  "postmaster",
  "hostmaster",
  "webmaster",
  "abuse",
  "security",
  "root",
  "noc",
  "ssl-admin",
  "no-reply",
  "noreply",
  "soroi",
  "mailer-daemon",
]);

const DEFAULT_GREETING = "Hi! Ask us anything. We usually answer within a day.";

function randomKey(bytes: number) {
  return randomBytes(bytes).toString("base64url");
}

function slug(text: string) {
  const value = text
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 30);
  return value.length >= 2 ? value : "support";
}

export function inboxAddress(row: Pick<InboxRow, "emailName">) {
  return `${row.emailName}@${env.INBOUND_EMAIL_DOMAIN}`;
}

export function widgetSnippet(row: Pick<InboxRow, "publicKey">) {
  return `<script src="${env.BASE_URL}/widget.js" data-key="${row.publicKey}" defer></script>`;
}

export function inboxView(row: InboxRow) {
  return {
    id: row.id,
    name: row.name,
    greeting: row.greeting,
    publicKey: row.publicKey,
    emailName: row.emailName,
    address: inboxAddress(row),
    notifyEmail: row.notifyEmail,
    allowedOrigins: row.allowedOrigins,
    snippet: widgetSnippet(row),
    chatPageUrl: `${env.BASE_URL}/chat/${row.publicKey}`,
  };
}

export type InboxView = ReturnType<typeof inboxView>;

export async function findInbox(db: DbOrTx, workspaceId: string) {
  const [row] = await db
    .select()
    .from(inbox)
    .where(eq(inbox.workspaceId, workspaceId));
  return row ?? null;
}

/** The workspace's inbox. The first call makes it, named after the workspace. */
export async function ensureInbox(
  db: DbOrTx,
  workspaceId: string,
  notifyEmail: string | null,
) {
  const existing = await findInbox(db, workspaceId);
  if (existing) return existing;
  const [workspace] = await db
    .select({ name: authWorkspace.name })
    .from(authWorkspace)
    .where(eq(authWorkspace.id, workspaceId));
  const name = workspace?.name ?? "Support";
  const base = slug(name);
  for (let attempt = 0; attempt < 5; attempt++) {
    const emailName =
      attempt === 0 && !RESERVED_EMAIL_NAMES.has(base)
        ? base
        : `${base}-${randomKey(3)
            .toLowerCase()
            .replace(/[^a-z0-9]/g, "x")}`;
    const [row] = await db
      .insert(inbox)
      .values({
        workspaceId,
        name,
        greeting: DEFAULT_GREETING,
        publicKey: randomKey(15),
        emailName,
        notifyEmail,
      })
      .onConflictDoNothing()
      .returning();
    if (row) return row;
    // Another request made it at the same moment, or the e-mail name is taken.
    const made = await findInbox(db, workspaceId);
    if (made) return made;
  }
  throw new Error("Could not pick a free e-mail name for the inbox.");
}

export type InboxChanges = {
  name?: string;
  greeting?: string;
  emailName?: string;
  notifyEmail?: string | null;
  allowedOrigins?: string[];
};

export function normalizeOrigin(value: string) {
  const text = value.trim();
  const url = new URL(/^https?:\/\//.test(text) ? text : `https://${text}`);
  return url.origin;
}

export async function updateInbox(
  db: DbOrTx,
  workspaceId: string,
  changes: InboxChanges,
) {
  const current = await ensureInbox(db, workspaceId, null);
  const emailName = changes.emailName?.trim().toLowerCase();
  if (emailName !== undefined && emailName !== current.emailName) {
    if (!EMAIL_NAME_PATTERN.test(emailName)) {
      throw new TRPCError({
        code: "BAD_REQUEST",
        message:
          "The e-mail name takes 2 to 40 small letters, digits and dashes.",
      });
    }
    if (RESERVED_EMAIL_NAMES.has(emailName)) {
      throw new TRPCError({
        code: "BAD_REQUEST",
        message: `${emailName}@${env.INBOUND_EMAIL_DOMAIN} is reserved. Pick another name.`,
      });
    }
    const [taken] = await db
      .select({ id: inbox.id })
      .from(inbox)
      .where(and(eq(inbox.emailName, emailName), ne(inbox.id, current.id)));
    if (taken) {
      throw new TRPCError({
        code: "CONFLICT",
        message: `${emailName}@${env.INBOUND_EMAIL_DOMAIN} is taken. Pick another name.`,
      });
    }
  }
  let allowedOrigins: string[] | undefined;
  if (changes.allowedOrigins) {
    try {
      allowedOrigins = [
        ...new Set(
          changes.allowedOrigins
            .filter((item) => item.trim())
            .map(normalizeOrigin),
        ),
      ];
    } catch {
      throw new TRPCError({
        code: "BAD_REQUEST",
        message: "Write each site as an address, like https://example.com.",
      });
    }
  }
  const [row] = await db
    .update(inbox)
    .set({
      name: changes.name?.trim() || undefined,
      greeting: changes.greeting?.trim() || undefined,
      emailName,
      notifyEmail:
        changes.notifyEmail === undefined
          ? undefined
          : changes.notifyEmail?.trim().toLowerCase() || null,
      allowedOrigins,
      updatedAt: new Date(),
    })
    .where(eq(inbox.id, current.id))
    .returning();
  return row!;
}
