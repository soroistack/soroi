import { createHash, randomBytes, randomUUID } from "node:crypto";
import type {
  DocumentRow,
  SignerRow,
} from "~/features/documents/server/schema";
import type { DbOrTx } from "~/platform/db";
import { TRPCError } from "@trpc/server";
import { and, asc, desc, eq, inArray, isNull } from "drizzle-orm";
import { containerFileName } from "~/features/asice/server/asice";
import { document, signer } from "~/features/documents/server/schema";
import { sendEmail } from "~/features/mail/server/send";
import { inviteEmail } from "~/features/mail/server/templates";
import { writeBlob, blobStore } from "~/features/storage/server/blob-store";
import { env } from "~/platform/env";

export type Owner = {
  userId: string;
  workspaceId: string;
  name: string;
  email: string;
};

export function notFound(message = "This document does not exist."): never {
  throw new TRPCError({ code: "NOT_FOUND", message });
}

export function badRequest(message: string): never {
  throw new TRPCError({ code: "BAD_REQUEST", message });
}

export const isUuid = (value: string) =>
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);

export const newToken = () => randomBytes(24).toString("base64url");

export const signerUrl = (token: string) => `${env.BASE_URL}/s/${token}`;
export const documentUrl = (id: string) => `${env.BASE_URL}/d/${id}`;

export const maxFileBytes = () =>
  Math.round(env.SIGN_MAX_FILE_MB * 1024 * 1024);

/** The owner's document, or NOT_FOUND. Every owner query goes through here. */
export async function ownDocument(db: DbOrTx, owner: Owner, id: string) {
  if (!isUuid(id)) notFound();
  const [row] = await db
    .select()
    .from(document)
    .where(
      and(
        eq(document.id, id),
        eq(document.workspaceId, owner.workspaceId),
        eq(document.ownerId, owner.userId),
      ),
    );
  return row ?? notFound();
}

export async function createDocument(
  db: DbOrTx,
  owner: Owner,
  input: {
    title?: string;
    fileName: string;
    mime: string;
    bytes: Uint8Array;
    source?: string | null;
  },
) {
  if (input.bytes.byteLength === 0) badRequest("The file is empty.");
  if (input.bytes.byteLength > maxFileBytes())
    throw new TRPCError({
      code: "PAYLOAD_TOO_LARGE",
      message: `A file can be up to ${env.SIGN_MAX_FILE_MB} MB.`,
    });
  const fileName = containerFileName(input.fileName);
  const blobKey = `${owner.workspaceId}/${randomUUID()}`;
  await writeBlob(blobKey, input.bytes);
  const [row] = await db
    .insert(document)
    .values({
      workspaceId: owner.workspaceId,
      ownerId: owner.userId,
      title:
        input.title?.trim() || fileName.replace(/\.[^.]+$/, "") || fileName,
      fileName,
      mime: input.mime || "application/octet-stream",
      size: input.bytes.byteLength,
      sha256: createHash("sha256").update(input.bytes).digest("hex"),
      blobKey,
      source: input.source ?? null,
    })
    .returning();
  return row!;
}

export type DocumentStatus = "draft" | "waiting" | "signed";

export function documentStatus(
  doc: Pick<DocumentRow, "completedAt">,
  signers: Pick<SignerRow, "signedAt">[],
): DocumentStatus {
  if (doc.completedAt) return "signed";
  return signers.length === 0 ? "draft" : "waiting";
}

export async function listDocuments(db: DbOrTx, owner: Owner) {
  const docs = await db
    .select()
    .from(document)
    .where(
      and(
        eq(document.workspaceId, owner.workspaceId),
        eq(document.ownerId, owner.userId),
      ),
    )
    .orderBy(desc(document.createdAt));
  const signers = docs.length
    ? await db
        .select({
          documentId: signer.documentId,
          name: signer.name,
          signedAt: signer.signedAt,
        })
        .from(signer)
        .where(
          inArray(
            signer.documentId,
            docs.map((doc) => doc.id),
          ),
        )
        .orderBy(asc(signer.createdAt))
    : [];
  return docs.map((doc) => {
    const own = signers.filter((row) => row.documentId === doc.id);
    return {
      id: doc.id,
      title: doc.title,
      fileName: doc.fileName,
      createdAt: doc.createdAt,
      completedAt: doc.completedAt,
      status: documentStatus(doc, own),
      signed: own.filter((row) => row.signedAt).length,
      signers: own.map((row) => ({
        name: row.name,
        signed: Boolean(row.signedAt),
      })),
    };
  });
}

export async function documentSigners(db: DbOrTx, documentId: string) {
  return db
    .select()
    .from(signer)
    .where(eq(signer.documentId, documentId))
    .orderBy(asc(signer.createdAt));
}

/** What every party may see of a signer: no tokens, codes or network details. */
export function publicSigner(row: SignerRow) {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    invitedAt: row.invitedAt,
    signedAt: row.signedAt,
    method: row.method,
    signedName: row.signedName,
    identityCode: row.identityCode,
  };
}

export async function getDocument(db: DbOrTx, owner: Owner, id: string) {
  const doc = await ownDocument(db, owner, id);
  const signers = await documentSigners(db, doc.id);
  return {
    id: doc.id,
    title: doc.title,
    fileName: doc.fileName,
    mime: doc.mime,
    size: doc.size,
    sha256: doc.sha256,
    source: doc.source,
    createdAt: doc.createdAt,
    completedAt: doc.completedAt,
    sentAt: doc.sentAt,
    status: documentStatus(doc, signers),
    hasSmartId: signers.some((row) => row.method === "smart-id"),
    signers: signers.map((row) => ({
      ...publicSigner(row),
      // Only the owner sees the links, to copy them or to sign as themselves.
      url: signerUrl(row.token),
      isOwner: row.email.toLowerCase() === owner.email.toLowerCase(),
    })),
  };
}

export async function renameDocument(
  db: DbOrTx,
  owner: Owner,
  id: string,
  title: string,
) {
  await ownDocument(db, owner, id);
  const clean = title.trim();
  if (!clean) badRequest("Give the document a title.");
  await db.update(document).set({ title: clean }).where(eq(document.id, id));
}

export async function deleteDocument(db: DbOrTx, owner: Owner, id: string) {
  const doc = await ownDocument(db, owner, id);
  await db.delete(document).where(eq(document.id, doc.id));
  // The row goes first: a failed blob delete leaves only an orphan object.
  await blobStore()
    .remove(doc.blobKey)
    .catch((error: unknown) => console.error("Blob delete failed", error));
}

async function sendInvite(owner: Owner, doc: DocumentRow, row: SignerRow) {
  const mail = inviteEmail({
    from: owner.name || owner.email,
    title: doc.title,
    url: signerUrl(row.token),
  });
  return sendEmail({ to: row.email, ...mail });
}

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function addSigner(
  db: DbOrTx,
  owner: Owner,
  input: { documentId: string; name: string; email: string; invite: boolean },
) {
  const doc = await ownDocument(db, owner, input.documentId);
  if (doc.completedAt)
    badRequest("Everyone has signed. Make a new document to add people.");
  const email = input.email.trim().toLowerCase();
  if (!emailPattern.test(email)) badRequest("Check the e-mail address.");
  const existing = await documentSigners(db, doc.id);
  if (existing.some((row) => row.email.toLowerCase() === email))
    badRequest("This person is already on the list.");
  const [row] = await db
    .insert(signer)
    .values({
      documentId: doc.id,
      name: input.name.trim() || email,
      email,
      token: newToken(),
    })
    .returning();
  let invited = false;
  if (input.invite && row!.email.toLowerCase() !== owner.email.toLowerCase()) {
    invited = await sendInvite(owner, doc, row!);
    if (invited)
      await db
        .update(signer)
        .set({ invitedAt: new Date() })
        .where(eq(signer.id, row!.id));
  }
  return { id: row!.id, url: signerUrl(row!.token), invited };
}

async function ownSigner(
  db: DbOrTx,
  owner: Owner,
  documentId: string,
  signerId: string,
) {
  const doc = await ownDocument(db, owner, documentId);
  if (!isUuid(signerId)) notFound("This person is not on the list.");
  const [row] = await db
    .select()
    .from(signer)
    .where(and(eq(signer.id, signerId), eq(signer.documentId, doc.id)));
  return { doc, row: row ?? notFound("This person is not on the list.") };
}

export async function inviteAgain(
  db: DbOrTx,
  owner: Owner,
  documentId: string,
  signerId: string,
) {
  const { doc, row } = await ownSigner(db, owner, documentId, signerId);
  if (row.signedAt) badRequest("This person has signed already.");
  const sent = await sendInvite(owner, doc, row);
  if (!sent) badRequest("E-mail is not set up on this server.");
  await db
    .update(signer)
    .set({ invitedAt: new Date() })
    .where(eq(signer.id, row.id));
}

export async function removeSigner(
  db: DbOrTx,
  owner: Owner,
  documentId: string,
  signerId: string,
) {
  const { row } = await ownSigner(db, owner, documentId, signerId);
  if (row.signedAt) badRequest("A signature cannot be removed.");
  await db.delete(signer).where(eq(signer.id, row.id));
  await completeIfDone(db, documentId);
}

/** The owner's own signer row, made when missing. Returns the link to sign with. */
export async function signerForOwner(
  db: DbOrTx,
  owner: Owner,
  documentId: string,
) {
  const doc = await ownDocument(db, owner, documentId);
  const signers = await documentSigners(db, doc.id);
  const mine = signers.find(
    (row) => row.email.toLowerCase() === owner.email.toLowerCase(),
  );
  if (mine) return signerUrl(mine.token);
  if (doc.completedAt)
    badRequest("Everyone has signed. Make a new document to add people.");
  const [row] = await db
    .insert(signer)
    .values({
      documentId: doc.id,
      name: owner.name || owner.email,
      email: owner.email.toLowerCase(),
      token: newToken(),
    })
    .returning();
  return signerUrl(row!.token);
}

/** Marks the document complete once every signer has signed. True when it just became complete. */
export async function completeIfDone(db: DbOrTx, documentId: string) {
  const signers = await documentSigners(db, documentId);
  const done = signers.length > 0 && signers.every((row) => row.signedAt);
  if (!done) return false;
  const updated = await db
    .update(document)
    .set({ completedAt: new Date() })
    .where(and(eq(document.id, documentId), isNull(document.completedAt)))
    .returning({ completedAt: document.completedAt });
  return updated.length > 0;
}
