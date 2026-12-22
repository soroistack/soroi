import type { DbOrTx } from "~/platform/db";
import { readExtraEmails } from "@soroi/suite/extra-emails";
import { TRPCError } from "@trpc/server";
import { and, asc, desc, eq, inArray, isNull, sql } from "drizzle-orm";
import { authMember, authUser } from "~/features/access/server/auth-tables";
import { pageAccess } from "~/features/access/server/schema";
import { pageTitle } from "~/features/pages/page-cache";
import { page } from "~/features/pages/server/schema";
import { accountUrl } from "~/platform/account-links";
import { pool } from "~/platform/db";
import { escapeHtml as escape, sendEmail } from "~/platform/email";
import { env } from "~/platform/env";

export type Viewer = { id: string; email: string; emailVerified: boolean };

// added: the e-mail has a Soroi account, so the page is in their list at once.
// email_off: no e-mail is set up, so nothing was sent and the person needs the link.
export type InviteResult = "added" | "sent" | "email_off";

const notFound = () =>
  new TRPCError({ code: "NOT_FOUND", message: "Page not found." });
const badRequest = (message: string) =>
  new TRPCError({ code: "BAD_REQUEST", message });

export function normalizeEmail(email: string) {
  return email.trim().toLowerCase();
}

function displayName(person: { name: string | null; email: string }) {
  return person.name?.trim() || person.email;
}

const pageUrl = (pageId: string) => `${env.BASE_URL}/p/${pageId}`;

// The sign-up link of an invite. After sign-up Account sends the person back to the page.
export function inviteUrl(pageId: string, email: string) {
  return accountUrl(
    `/signup?email=${encodeURIComponent(email)}&next=${encodeURIComponent(pageUrl(pageId))}`,
  );
}

// Members of the page's workspace see the page as theirs. Anyone else needs an access row.
// A person with no workspace passes null.
export async function openPage(
  db: DbOrTx,
  viewer: Viewer,
  workspaceId: string | null,
  pageId: string,
) {
  const [found] = await db.select().from(page).where(eq(page.id, pageId));
  if (!found) throw notFound();
  if (found.workspaceId === workspaceId) return { page: found, guest: false };
  const [access] = await db
    .select({ invitedBy: pageAccess.invitedBy })
    .from(pageAccess)
    .where(
      and(eq(pageAccess.pageId, pageId), eq(pageAccess.userId, viewer.id)),
    );
  if (!access) throw notFound();
  return { page: found, guest: true, invitedBy: access.invitedBy };
}

export async function userName(db: DbOrTx, userId: string) {
  const [row] = await db
    .select({ name: authUser.name, email: authUser.email })
    .from(authUser)
    .where(eq(authUser.id, userId));
  return row ? displayName(row) : "Someone";
}

// The people with access, for the share dialog and the names next to the page.
export function listAccess(db: DbOrTx, pageId: string) {
  return db
    .select({
      id: pageAccess.id,
      userId: pageAccess.userId,
      name: sql<string>`coalesce(${authUser.name}, '')`,
      email: sql<string>`coalesce(${authUser.email}, ${pageAccess.email})`,
      pending: sql<boolean>`${pageAccess.userId} is null`,
    })
    .from(pageAccess)
    .leftJoin(authUser, eq(authUser.id, pageAccess.userId))
    .where(eq(pageAccess.pageId, pageId))
    .orderBy(asc(pageAccess.createdAt));
}

async function sendInvite(
  db: DbOrTx,
  inviterId: string,
  found: { id: string; title: string },
  email: string,
  hasAccount: boolean,
): Promise<boolean> {
  const inviter = await userName(db, inviterId);
  const title = pageTitle(found.title);
  const subject = `${inviter} shared "${title}" with you in Soroi Notes`;
  if (hasAccount) {
    const url = pageUrl(found.id);
    return sendEmail({
      to: email,
      subject,
      text: `${inviter} shared the page "${title}" with you in Soroi Notes. You can read and edit it.\n\nOpen it:\n${url}`,
      html: `<p>${escape(inviter)} shared the page <strong>${escape(title)}</strong> with you in Soroi Notes. You can read and edit it.</p><p><a href="${escape(url)}">Open the page</a></p>`,
    });
  }
  const url = inviteUrl(found.id, email);
  return sendEmail({
    to: email,
    subject,
    text: `${inviter} shared the page "${title}" with you in Soroi Notes. You can read and edit it.\n\nMake a free Soroi account with this e-mail address to open it:\n${url}\n\nAlready have one? Sign in with ${email} and the page is in your list.`,
    html: `<p>${escape(inviter)} shared the page <strong>${escape(title)}</strong> with you in Soroi Notes. You can read and edit it.</p><p><a href="${escape(url)}">Make a free Soroi account</a> with this e-mail address to open it.</p><p>Already have one? Sign in with ${escape(email)} and the page is in your list.</p>`,
  });
}

// Gives one person access by e-mail. An account with that verified e-mail gets it at once.
// Anyone else gets an invite that waits until they sign in with the e-mail.
export async function invite(
  db: DbOrTx,
  inviterId: string,
  workspaceId: string,
  pageId: string,
  rawEmail: string,
): Promise<{ result: InviteResult; link: string | null }> {
  const email = normalizeEmail(rawEmail);
  const [found] = await db
    .select({ id: page.id, title: page.title, workspaceId: page.workspaceId })
    .from(page)
    .where(and(eq(page.id, pageId), eq(page.workspaceId, workspaceId)));
  if (!found) throw notFound();

  const [account] = await db
    .select({
      id: authUser.id,
      member: sql<boolean>`exists (select 1 from ${authMember} where ${authMember.workspaceId} = ${workspaceId} and ${authMember.userId} = ${authUser.id})`,
    })
    .from(authUser)
    .where(
      sql`lower(${authUser.email}) = ${email} and ${authUser.emailVerifiedAt} is not null`,
    );
  if (account?.member)
    throw badRequest(
      `${email} is in this workspace and sees every page already.`,
    );

  const [taken] = await db
    .select({ id: pageAccess.id })
    .from(pageAccess)
    .where(
      and(
        eq(pageAccess.pageId, pageId),
        account
          ? eq(pageAccess.userId, account.id)
          : eq(pageAccess.email, email),
      ),
    );
  if (taken) throw badRequest(`${email} has access already.`);

  await db.insert(pageAccess).values({
    pageId,
    userId: account?.id ?? null,
    email: account ? null : email,
    invitedBy: inviterId,
  });
  // A failed send keeps the access. The person then gets the link to pass on.
  const sent = await sendInvite(db, inviterId, found, email, !!account).catch(
    (error: unknown) => {
      console.error("Page invite e-mail failed", error);
      return false;
    },
  );
  if (account) return { result: "added", link: null };
  return sent
    ? { result: "sent", link: null }
    : { result: "email_off", link: inviteUrl(pageId, email) };
}

// Members of the page's workspace remove anyone. A guest can only remove themselves.
export async function removeAccess(
  db: DbOrTx,
  viewer: Viewer,
  workspaceId: string | null,
  accessId: string,
) {
  const [row] = await db
    .select({
      id: pageAccess.id,
      userId: pageAccess.userId,
      workspaceId: page.workspaceId,
    })
    .from(pageAccess)
    .innerJoin(page, eq(page.id, pageAccess.pageId))
    .where(eq(pageAccess.id, accessId));
  if (!row || (row.workspaceId !== workspaceId && row.userId !== viewer.id))
    throw new TRPCError({ code: "NOT_FOUND", message: "Access not found." });
  await db.delete(pageAccess).where(eq(pageAccess.id, row.id));
}

// Pages of other workspaces that people shared with the viewer.
export function sharedWithMe(db: DbOrTx, userId: string) {
  return db
    .select({
      id: page.id,
      title: page.title,
      excerpt: sql<string>`left(${page.text}, 160)`,
      updatedAt: page.updatedAt,
      sharedBy: sql<string>`coalesce(nullif(trim(${authUser.name}), ''), ${authUser.email}, '')`,
    })
    .from(pageAccess)
    .innerJoin(page, eq(page.id, pageAccess.pageId))
    .leftJoin(authUser, eq(authUser.id, pageAccess.invitedBy))
    .where(eq(pageAccess.userId, userId))
    .orderBy(desc(page.updatedAt));
}

// Turns invites to any confirmed e-mail of the viewer into access. A page the viewer has already keeps one row.
export async function claimInvites(db: DbOrTx, viewer: Viewer) {
  if (!viewer.emailVerified) return;
  const emails = [
    normalizeEmail(viewer.email),
    ...(await readExtraEmails(pool, viewer.id)),
  ];
  await db.transaction(async (tx) => {
    const waiting = await tx
      .select({ id: pageAccess.id, pageId: pageAccess.pageId })
      .from(pageAccess)
      .where(and(inArray(pageAccess.email, emails), isNull(pageAccess.userId)));
    if (waiting.length === 0) return;
    const had = await tx
      .select({ pageId: pageAccess.pageId })
      .from(pageAccess)
      .where(
        and(
          eq(pageAccess.userId, viewer.id),
          inArray(
            pageAccess.pageId,
            waiting.map((row) => row.pageId),
          ),
        ),
      );
    // Two of the viewer's e-mails can be invited to one page. The first invite becomes the access.
    const hadIds = new Set(had.map((row) => row.pageId));
    const link = waiting.filter(
      (row) => !hadIds.has(row.pageId) && hadIds.add(row.pageId),
    );
    const drop = waiting.filter((row) => !link.includes(row));
    if (drop.length > 0)
      await tx.delete(pageAccess).where(
        inArray(
          pageAccess.id,
          drop.map((row) => row.id),
        ),
      );
    if (link.length > 0)
      await tx
        .update(pageAccess)
        .set({ userId: viewer.id, email: null })
        .where(
          inArray(
            pageAccess.id,
            link.map((row) => row.id),
          ),
        );
  });
}

// Whether the viewer has any page from another workspace, so a person without a workspace can use Notes.
export async function hasSharedPages(db: DbOrTx, userId: string) {
  const [row] = await db
    .select({ id: pageAccess.id })
    .from(pageAccess)
    .where(eq(pageAccess.userId, userId))
    .limit(1);
  return row !== undefined;
}
