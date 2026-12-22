import type { AttachmentRow, EmailRow } from "~/features/emails/server/schema";
import MailComposer from "nodemailer/lib/mail-composer";
import { parseMailbox } from "~/features/emails/server/address";

/** The e-mail as it goes over the wire. Bcc people are only in the envelope, never here. */
export function buildMime(row: EmailRow, attachments: AttachmentRow[]) {
  const boxes = (values: string[]) => values.map((v) => parseMailbox(v)!);
  return new MailComposer({
    from: parseMailbox(row.fromHeader)!,
    to: boxes(row.to),
    cc: boxes(row.cc),
    replyTo: boxes(row.replyTo),
    subject: row.subject,
    text: row.text ?? undefined,
    html: row.html ?? undefined,
    headers: row.headers,
    attachments: attachments.map((item) => ({
      filename: item.filename,
      content: item.content,
      contentType: item.contentType ?? undefined,
      cid: item.contentId ?? undefined,
    })),
    // The content comes from API callers, so it must never read a file or URL of the server.
    disableFileAccess: true,
    disableUrlAccess: true,
  })
    .compile()
    .build();
}
