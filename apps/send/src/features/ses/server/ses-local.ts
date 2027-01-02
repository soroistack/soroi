import { createHash, randomUUID } from "node:crypto";
import type {
  OutgoingEmail,
  Ses,
  SesIdentity,
} from "~/features/ses/server/ses-contract";
import { createTransport } from "nodemailer";
import { madeUpEvent } from "~/features/ses/server/made-up-event";
import { applySesEvent } from "~/features/ses/server/ses-events";
import { db } from "~/platform/db";
import { env } from "~/platform/env";

// Stands in for SES in development and tests. E-mail goes to the local mail catcher, and
// made-up SES events follow. The recipient picks the event: bounce@, complaint@, soft-bounce@
// or delay@ at any domain. Everybody else gets a delivery.

// Tests read the e-mails here. Nothing leaves the process.
export const testOutbox: OutgoingEmail[] = [];

const EVENT_DELAY_MS = 1_500;

function eventFor(address: string) {
  const name = address.split("@")[0]!.toLowerCase();
  if (name.startsWith("bounce")) return "bounce";
  if (name.startsWith("soft-bounce")) return "soft-bounce";
  if (name.startsWith("complaint")) return "complaint";
  if (name.startsWith("delay")) return "delay";
  return "delivery";
}

async function toMailCatcher(mail: OutgoingEmail) {
  const transport = createTransport(env.SMTP_URL);
  try {
    await transport.sendMail({
      envelope: { from: mail.from, to: mail.recipients },
      raw: mail.raw,
    });
  } catch (error) {
    console.info(
      `[send] No mail catcher at ${env.SMTP_URL} (${error instanceof Error ? error.message : error}). E-mail ${mail.emailId} to ${mail.recipients.join(", ")} is only in the log.`,
    );
  } finally {
    transport.close();
  }
}

// Domains under .test confirm on the first check. All others stay pending, as with no DNS records.
function identity(name: string, checked: boolean): SesIdentity {
  const done = checked && name.endsWith(".test");
  const state = done ? "found" : "pending";
  return {
    dkimTokens: [1, 2, 3].map((n) =>
      createHash("sha256").update(`${name}:${n}`).digest("hex").slice(0, 32),
    ),
    dkimZone: "dkim.amazonses.com",
    dkimState: state,
    mailFromState: state,
    sendingAllowed: done,
  };
}

export const localSes: Ses = {
  async send(mail) {
    const messageId = `local-${randomUUID()}`;
    if (env.APP_ENV === "test") {
      testOutbox.push(mail);
      return messageId;
    }
    await toMailCatcher(mail);
    setTimeout(() => {
      for (const recipient of mail.recipients) {
        applySesEvent(
          db,
          madeUpEvent(eventFor(recipient), {
            emailId: mail.emailId,
            messageId,
            recipient,
          }),
        ).catch((error: unknown) =>
          console.error("Made-up SES event failed", error),
        );
      }
    }, EVENT_DELAY_MS).unref();
    return messageId;
  },
  addDomain: async (name) => identity(name, false),
  readDomain: async (name) => identity(name, true),
  removeDomain: async () => {},
  readReceived: async () => {
    throw new Error("The local SES receives no e-mail.");
  },
};
