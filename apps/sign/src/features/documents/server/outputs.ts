import type { PDFFont } from "pdf-lib";
import type {
  DocumentRow,
  SignerRow,
} from "~/features/documents/server/schema";
import type { DbOrTx } from "~/platform/db";
import { eq } from "drizzle-orm";
import { PDFDocument, rgb, StandardFonts } from "pdf-lib";
import { buildAsice } from "~/features/asice/server/asice";
import { document } from "~/features/documents/server/schema";
import {
  badRequest,
  documentSigners,
  documentUrl,
  signerUrl,
} from "~/features/documents/server/service";
import { sendEmail } from "~/features/mail/server/send";
import { signedEmail } from "~/features/mail/server/templates";
import { readBlob } from "~/features/storage/server/blob-store";

// What a party downloads: the .asice with the Smart-ID signatures, and a report of every signature.

const baseName = (doc: DocumentRow) => doc.title.replace(/[\\/:*?"<>|]/g, "_");

export const asiceName = (doc: DocumentRow) => `${baseName(doc)}.asice`;
export const reportName = (doc: DocumentRow) =>
  `${baseName(doc)} - signatures.pdf`;

export async function asiceBytes(doc: DocumentRow, signers: SignerRow[]) {
  const xml = signers
    .filter((row) => row.method === "smart-id" && row.signatureXml)
    .sort((a, b) => a.signedAt!.getTime() - b.signedAt!.getTime())
    .map((row) => row.signatureXml!);
  if (xml.length === 0) return null;
  const bytes = await readBlob(doc.blobKey);
  return buildAsice({ name: doc.fileName, mime: doc.mime, bytes }, xml);
}

// The standard PDF fonts know only Latin-1 and a few more letters. Others lose their accents.
function writable(font: PDFFont, text: string) {
  return [...text]
    .map((char) => {
      try {
        font.encodeText(char);
        return char;
      } catch {
        const plain = char.normalize("NFD").replace(/[̀-ͯ]/g, "");
        try {
          font.encodeText(plain);
          return plain;
        } catch {
          return "?";
        }
      }
    })
    .join("");
}

const stamp = (date: Date) =>
  `${date.toISOString().slice(0, 19).replace("T", " ")} UTC`;

export async function reportPdf(doc: DocumentRow, signers: SignerRow[]) {
  const pdf = await PDFDocument.create();
  pdf.setTitle(`Signatures of ${doc.title}`);
  pdf.setProducer("Soroi Sign");
  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  let page = pdf.addPage([595, 842]);
  let y = 790;
  const line = (
    text: string,
    options: { size?: number; bold?: boolean; grey?: boolean } = {},
  ) => {
    const size = options.size ?? 10;
    if (y < 60) {
      page = pdf.addPage([595, 842]);
      y = 790;
    }
    const font = options.bold ? bold : regular;
    page.drawText(writable(font, text), {
      x: 56,
      y,
      size,
      font,
      color: options.grey ? rgb(0.4, 0.4, 0.45) : rgb(0.08, 0.08, 0.1),
      maxWidth: 483,
    });
    y -= size + 6;
  };
  line("Signature report", { size: 18, bold: true });
  y -= 6;
  line(doc.title, { size: 13, bold: true });
  line(`File: ${doc.fileName} (${doc.size} bytes)`);
  line(`SHA-256: ${doc.sha256}`, { size: 8 });
  line(`Created: ${stamp(doc.createdAt)}`);
  if (doc.completedAt) line(`Signed by everyone: ${stamp(doc.completedAt)}`);
  y -= 10;
  for (const row of signers) {
    line(row.signedName ?? row.name, { size: 12, bold: true });
    if (!row.signedAt) {
      line(`Not signed yet. Invited as ${row.email}.`, { grey: true });
    } else if (row.method === "smart-id") {
      line(
        `Qualified electronic signature with Smart-ID, ${stamp(row.signedAt)}`,
      );
      line(`Personal code: ${row.identityCode ?? ""}`);
      line("The signature is in the .asice file. Check it in DigiDoc.", {
        grey: true,
      });
    } else {
      line(
        `Simple electronic signature with an e-mail code, ${stamp(row.signedAt)}`,
      );
      line(`E-mail: ${row.email}. Typed name: ${row.signedName ?? ""}`);
      line(`IP address: ${row.ip ?? "unknown"}`, { grey: true });
    }
    y -= 8;
  }
  y -= 4;
  line(
    "Every signature covers the file with the SHA-256 above. A changed file has another SHA-256.",
    { size: 8, grey: true },
  );
  return pdf.save();
}

// Resend refuses e-mails over 40 MB. Base64 makes files a third larger.
const ATTACH_LIMIT = 25 * 1024 * 1024;

/** E-mails the signed files to every signer and to the owner. */
export async function sendToEveryone(
  db: DbOrTx,
  doc: DocumentRow,
  ownerEmail: string,
) {
  if (!doc.completedAt) badRequest("Not everyone has signed yet.");
  const signers = await documentSigners(db, doc.id);
  const asice = await asiceBytes(doc, signers);
  const report = await reportPdf(doc, signers);
  const attachments = [
    ...(asice ? [{ filename: asiceName(doc), content: asice }] : []),
    { filename: reportName(doc), content: report },
  ];
  const size = attachments.reduce(
    (sum, item) => sum + item.content.byteLength,
    0,
  );
  const attached = size <= ATTACH_LIMIT;
  const names = signers.map((row) => row.signedName ?? row.name);
  const recipients = [
    ...signers.map((row) => ({ email: row.email, url: signerUrl(row.token) })),
    ...(signers.some(
      (row) => row.email.toLowerCase() === ownerEmail.toLowerCase(),
    )
      ? []
      : [{ email: ownerEmail, url: documentUrl(doc.id) }]),
  ];
  for (const recipient of recipients) {
    const mail = signedEmail({
      title: doc.title,
      names,
      url: recipient.url,
      attached,
    });
    const sent = await sendEmail({
      to: recipient.email,
      ...mail,
      attachments: attached ? attachments : undefined,
    });
    if (!sent) badRequest("E-mail is not set up on this server.");
  }
  await db
    .update(document)
    .set({ sentAt: new Date() })
    .where(eq(document.id, doc.id));
  return recipients.length;
}
