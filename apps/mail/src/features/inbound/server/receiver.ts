import { readFileSync } from "node:fs";
import type { SMTPServerSession } from "smtp-server";
import type { SenderCheck } from "~/features/inbound/server/sender-check";
import type { Mailbox } from "~/features/mailbox/server/schema";
import { SMTPServer } from "smtp-server";
import { receiveMessage } from "~/features/inbound/server/receive";
import {
  checkSender,
  NOT_CHECKED,
} from "~/features/inbound/server/sender-check";
import {
  mailboxByInboundName,
  quotaBytes,
  usedBytes,
} from "~/features/mailbox/server/service";
import { findUser } from "~/features/members/server/find-user";
import { db } from "~/platform/db";
import { env } from "~/platform/env";

// Gmail takes in mails up to 50 MB, and the transport encoding is part of that.
const MAX_BYTES = 50 * 1024 * 1024;

function refusal(responseCode: number, text: string) {
  return Object.assign(new Error(text), { responseCode });
}

async function recipient(address: string): Promise<Mailbox> {
  const at = address.lastIndexOf("@");
  const box =
    address.slice(at + 1).toLowerCase() === env.MAIL_INBOUND_DOMAIN
      ? await mailboxByInboundName(db, address.slice(0, at))
      : null;
  // One answer for every reason, so nobody learns which addresses exist.
  if (!box || !(await findUser(db, box.userId)))
    throw refusal(550, "No such address");
  if ((await usedBytes(db, box)) >= quotaBytes())
    throw refusal(452, "The mailbox is full");
  return box;
}

async function take(raw: Buffer, session: SMTPServerSession): Promise<void> {
  // Local mail has no sender domain with DNS records to ask.
  const check: SenderCheck =
    env.APP_ENV === "production"
      ? await checkSender(raw, {
          ip: session.remoteAddress,
          helo: session.hostNameAppearsAs || "",
          sender: session.envelope.mailFrom
            ? session.envelope.mailFrom.address
            : "",
        })
      : NOT_CHECKED;
  for (const { address } of session.envelope.rcptTo)
    await receiveMessage(await recipient(address), raw, check);
}

/** The mail receiver: takes mail for the addresses of our mailboxes and nothing else. It never sends. */
export function createReceiver() {
  const tls =
    env.SMTP_TLS_CERT && env.SMTP_TLS_KEY
      ? {
          cert: readFileSync(env.SMTP_TLS_CERT),
          key: readFileSync(env.SMTP_TLS_KEY),
        }
      : null;
  if (!tls && env.APP_ENV === "production")
    throw new Error(
      "SMTP_TLS_CERT and SMTP_TLS_KEY are not set. Without them Google would send the mail unencrypted.",
    );
  const server = new SMTPServer({
    name: env.MAIL_INBOUND_DOMAIN,
    banner: "Soroi Mail",
    size: MAX_BYTES,
    maxClients: 20,
    disableReverseLookup: true,
    disabledCommands: tls ? ["AUTH"] : ["AUTH", "STARTTLS"],
    ...tls,
    onRcptTo({ address }, _session, done) {
      recipient(address).then(() => done(), done);
    },
    onData(stream, session, done) {
      const chunks: Buffer[] = [];
      let size = 0;
      stream.on("data", (chunk: Buffer) => {
        size += chunk.length;
        if (size <= MAX_BYTES) chunks.push(chunk);
      });
      stream.on("error", done);
      stream.on("end", () => {
        if (size > MAX_BYTES) return done(refusal(552, "Message too large"));
        take(Buffer.concat(chunks), session).then(
          () => done(),
          (error: Error & { responseCode?: number }) => {
            if (error.responseCode) return done(error);
            console.error("A message could not be stored", error);
            // The sender tries again later. What was already filed is left out then.
            done(refusal(451, "Try again later"));
          },
        );
      });
    },
  });
  server.on("error", (error) => console.error("Mail receiver:", error.message));
  return server;
}
