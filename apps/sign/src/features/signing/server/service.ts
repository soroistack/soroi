import {
  createHash,
  randomBytes,
  randomInt,
  timingSafeEqual,
} from "node:crypto";
import type {
  SignerRow,
  SmartIdAttemptRow,
} from "~/features/documents/server/schema";
import type { SmartIdCountry } from "~/features/smart-id/server/client";
import type { DbOrTx } from "~/platform/db";
import { TRPCError } from "@trpc/server";
import { and, desc, eq, gt, isNull } from "drizzle-orm";
import {
  issuerCertificate,
  ocspGood,
  signerIdentity,
  timestamp,
} from "~/features/asice/server/trust";
import {
  draftSignature,
  signatureXml,
  timestampedBytes,
} from "~/features/asice/server/xades";
import {
  document,
  signer,
  smartIdAttempt,
} from "~/features/documents/server/schema";
import {
  badRequest,
  completeIfDone,
  documentSigners,
  documentStatus,
  publicSigner,
} from "~/features/documents/server/service";
import { sendEmail } from "~/features/mail/server/send";
import { codeEmail } from "~/features/mail/server/templates";
import {
  semanticsIdentifier,
  sessionStatus,
  SmartIdError,
  startCertificateChoice,
  startSignature,
  verifyPss,
} from "~/features/smart-id/server/client";
import { smartIdSetup } from "~/features/smart-id/server/config";

// The signer's side. A signer is anyone with the link: no Soroi account needed.

export type RequestInfo = { ip: string | null; userAgent: string | null };

const gone = (): never => {
  throw new TRPCError({
    code: "NOT_FOUND",
    message: "This link does not work. Ask the sender for a new one.",
  });
};

export async function signerByToken(db: DbOrTx, token: string) {
  if (!/^[A-Za-z0-9_-]{20,64}$/.test(token)) gone();
  const [row] = await db
    .select({ signer, document })
    .from(signer)
    .innerJoin(document, eq(document.id, signer.documentId))
    .where(eq(signer.token, token));
  return row ?? gone();
}

export async function signingView(db: DbOrTx, token: string) {
  const { signer: me, document: doc } = await signerByToken(db, token);
  const signers = await documentSigners(db, doc.id);
  const setup = smartIdSetup();
  return {
    document: {
      id: doc.id,
      title: doc.title,
      fileName: doc.fileName,
      mime: doc.mime,
      size: doc.size,
      sha256: doc.sha256,
      createdAt: doc.createdAt,
      completedAt: doc.completedAt,
      status: documentStatus(doc, signers),
      hasSmartId: signers.some((row) => row.method === "smart-id"),
    },
    me: publicSigner(me),
    signers: signers.map(publicSigner),
    smartId: setup ? { demo: setup.demo } : null,
  };
}

function requireUnsigned(row: SignerRow) {
  if (row.signedAt) badRequest("You have signed this document already.");
}

const FAILED_TEXT = "Smart-ID could not sign. Try again.";

function failure(error: unknown) {
  if (error instanceof SmartIdError) return error.message;
  if (error instanceof TRPCError) return error.message;
  console.error("Smart-ID signing failed", error);
  return FAILED_TEXT;
}

export async function startSmartId(
  db: DbOrTx,
  token: string,
  input: { country: SmartIdCountry; personalCode: string },
) {
  const setup = smartIdSetup();
  if (!setup) badRequest("Smart-ID is not set up on this server.");
  const { signer: me } = await signerByToken(db, token);
  requireUnsigned(me);
  const code = input.personalCode.replace(/\s+/g, "");
  if (!/^[0-9-]{6,20}$/.test(code)) badRequest("Check the personal code.");
  // Each try sends a request to the person's phone. Ten tries an hour stop someone with the link
  // from flooding a phone.
  const recent = await db
    .select({ id: smartIdAttempt.id })
    .from(smartIdAttempt)
    .where(
      and(
        eq(smartIdAttempt.signerId, me.id),
        gt(smartIdAttempt.createdAt, new Date(Date.now() - 60 * 60 * 1000)),
      ),
    );
  if (recent.length >= 10)
    throw new TRPCError({
      code: "TOO_MANY_REQUESTS",
      message: "Too many tries. Wait an hour, then try again.",
    });
  try {
    const sessionId = await startCertificateChoice(
      setup.config,
      semanticsIdentifier(input.country, code),
    );
    const [row] = await db
      .insert(smartIdAttempt)
      .values({ signerId: me.id, stage: "certificate", sessionId })
      .returning({ id: smartIdAttempt.id });
    return { attemptId: row!.id };
  } catch (error) {
    badRequest(failure(error));
  }
}

export type PollResult =
  | { stage: "certificate" }
  | { stage: "signing"; code: string; name: string }
  | { stage: "done" }
  | { stage: "failed"; error: string };

async function setAttempt(
  db: DbOrTx,
  id: string,
  values: Partial<SmartIdAttemptRow>,
) {
  await db.update(smartIdAttempt).set(values).where(eq(smartIdAttempt.id, id));
}

/**
 * Moves one Smart-ID try on: certificate, then the signature, then the time-stamp and OCSP.
 * The page calls it again and again. Each call waits a few seconds for the phone.
 */
export async function pollSmartId(
  db: DbOrTx,
  token: string,
  attemptId: string,
  request: RequestInfo,
): Promise<PollResult> {
  const setup = smartIdSetup();
  if (!setup) badRequest("Smart-ID is not set up on this server.");
  const { signer: me, document: doc } = await signerByToken(db, token);
  const [attempt] = await db
    .select()
    .from(smartIdAttempt)
    .where(
      and(eq(smartIdAttempt.id, attemptId), eq(smartIdAttempt.signerId, me.id)),
    )
    .orderBy(desc(smartIdAttempt.createdAt));
  if (!attempt) badRequest("Start signing again.");
  if (attempt.stage === "done") return { stage: "done" };
  if (attempt.stage === "failed")
    return { stage: "failed", error: attempt.error ?? FAILED_TEXT };
  try {
    const status = await sessionStatus(setup.config, attempt.sessionId, 4000);
    if (status.state === "RUNNING") {
      if (attempt.stage === "certificate") return { stage: "certificate" };
      return {
        stage: "signing",
        code: attempt.code ?? "",
        name: signerIdentity(Buffer.from(attempt.certDer!, "base64")).name,
      };
    }
    if (attempt.stage === "certificate") {
      if (status.certificateLevel !== "QUALIFIED")
        badRequest("This Smart-ID account cannot give a qualified signature.");
      const signatureId = `S-${randomBytes(8).toString("hex")}`;
      const signingTime = new Date();
      const draft = draftSignature({
        id: signatureId,
        certDer: status.certDer,
        file: {
          name: doc.fileName,
          mime: doc.mime,
          sha256: Buffer.from(doc.sha256, "hex"),
        },
        signingTime,
      });
      const started = await startSignature(
        setup.config,
        status.documentNumber,
        draft.digest,
        `Sign ${doc.title}`,
      );
      await setAttempt(db, attempt.id, {
        stage: "signing",
        sessionId: started.sessionId,
        documentNumber: status.documentNumber,
        certDer: status.certDer.toString("base64"),
        signatureId,
        signingTime,
        code: started.code,
      });
      return {
        stage: "signing",
        code: started.code,
        name: signerIdentity(status.certDer).name,
      };
    }
    // The signature is back. It must be by the same certificate, over the same SignedInfo.
    const certDer = Buffer.from(attempt.certDer!, "base64");
    if (!status.certDer.equals(certDer))
      badRequest("Smart-ID signed with another certificate. Try again.");
    const draft = draftSignature({
      id: attempt.signatureId!,
      certDer,
      file: {
        name: doc.fileName,
        mime: doc.mime,
        sha256: Buffer.from(doc.sha256, "hex"),
      },
      signingTime: attempt.signingTime!,
    });
    const value = status.signature;
    if (!value || !verifyPss(certDer, draft.signedBytes, value))
      badRequest("The signature from Smart-ID does not check out. Try again.");
    const issuer = await issuerCertificate(certDer);
    const stamp = await timestamp(setup.tsaUrl, timestampedBytes(draft, value));
    const ocsp = await ocspGood(certDer, issuer);
    const xml = signatureXml(draft, {
      value,
      timestampToken: stamp.token,
      caCerts: [issuer],
      ocspResponse: ocsp,
    });
    const identity = signerIdentity(certDer);
    const updated = await db
      .update(signer)
      .set({
        signedAt: stamp.time,
        method: "smart-id",
        signedName: identity.name,
        identityCode: identity.serialNumber,
        signatureXml: xml,
        ip: request.ip,
        userAgent: request.userAgent,
      })
      .where(and(eq(signer.id, me.id), isNull(signer.signedAt)))
      .returning({ id: signer.id });
    if (updated.length === 0)
      badRequest("You have signed this document already.");
    await setAttempt(db, attempt.id, { stage: "done" });
    await completeIfDone(db, doc.id);
    return { stage: "done" };
  } catch (error) {
    const text = failure(error);
    await setAttempt(db, attempt.id, { stage: "failed", error: text });
    return { stage: "failed", error: text };
  }
}

const hashCode = (signerId: string, code: string) =>
  createHash("sha256").update(`${signerId}:${code}`).digest("hex");

export async function sendEmailCode(db: DbOrTx, token: string) {
  const { signer: me, document: doc } = await signerByToken(db, token);
  requireUnsigned(me);
  // One code a minute is enough for a slow inbox.
  if (
    me.emailCodeExpiresAt &&
    me.emailCodeExpiresAt.getTime() - 9 * 60 * 1000 > Date.now()
  )
    badRequest("A code was sent less than a minute ago. Check your inbox.");
  const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
  await db
    .update(signer)
    .set({
      emailCodeHash: hashCode(me.id, code),
      emailCodeExpiresAt: new Date(Date.now() + 10 * 60 * 1000),
      emailCodeTries: 0,
    })
    .where(eq(signer.id, me.id));
  const sent = await sendEmail({
    to: me.email,
    ...codeEmail({ code, title: doc.title }),
  });
  if (!sent) badRequest("E-mail is not set up on this server.");
  return { email: me.email };
}

export async function signWithEmail(
  db: DbOrTx,
  token: string,
  input: { code: string; name: string },
  request: RequestInfo,
) {
  const { signer: me, document: doc } = await signerByToken(db, token);
  requireUnsigned(me);
  const name = input.name.trim();
  if (name.length < 2) badRequest("Type your full name.");
  if (
    !me.emailCodeHash ||
    !me.emailCodeExpiresAt ||
    me.emailCodeExpiresAt < new Date()
  )
    badRequest("The code has expired. Send a new one.");
  if (me.emailCodeTries >= 5)
    badRequest("Too many wrong codes. Send a new one.");
  const given = Buffer.from(hashCode(me.id, input.code.replace(/\s+/g, "")));
  const stored = Buffer.from(me.emailCodeHash);
  if (given.length !== stored.length || !timingSafeEqual(given, stored)) {
    await db
      .update(signer)
      .set({ emailCodeTries: me.emailCodeTries + 1 })
      .where(eq(signer.id, me.id));
    badRequest("The code is wrong. Check the e-mail and try again.");
  }
  const updated = await db
    .update(signer)
    .set({
      signedAt: new Date(),
      method: "email",
      signedName: name,
      ip: request.ip,
      userAgent: request.userAgent,
      emailCodeHash: null,
      emailCodeExpiresAt: null,
    })
    .where(and(eq(signer.id, me.id), isNull(signer.signedAt)))
    .returning({ id: signer.id });
  if (updated.length === 0)
    badRequest("You have signed this document already.");
  await completeIfDone(db, doc.id);
}
