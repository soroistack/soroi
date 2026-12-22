import type { SesEvent } from "~/features/ses/server/ses-events";

export type MadeUpKind =
  | "bounce"
  | "soft-bounce"
  | "complaint"
  | "delay"
  | "delivery";

/** An SES event as SNS brings it, for development, the seed and tests. */
export function madeUpEvent(
  kind: MadeUpKind,
  about: { emailId: string; messageId: string; recipient: string; at?: Date },
): SesEvent {
  const timestamp = (about.at ?? new Date()).toISOString();
  const mail = {
    messageId: about.messageId,
    timestamp,
    tags: { soroi_email: [about.emailId] },
  };
  const emailAddress = about.recipient;
  switch (kind) {
    case "bounce":
      return {
        eventType: "Bounce",
        mail,
        bounce: {
          bounceType: "Permanent",
          bounceSubType: "General",
          timestamp,
          bouncedRecipients: [
            {
              emailAddress,
              status: "5.1.1",
              diagnosticCode: "smtp; 550 5.1.1 user unknown",
            },
          ],
        },
      };
    case "soft-bounce":
      return {
        eventType: "Bounce",
        mail,
        bounce: {
          bounceType: "Transient",
          bounceSubType: "MailboxFull",
          timestamp,
          bouncedRecipients: [
            {
              emailAddress,
              status: "4.2.2",
              diagnosticCode: "smtp; 452 4.2.2 mailbox full",
            },
          ],
        },
      };
    case "complaint":
      return {
        eventType: "Complaint",
        mail,
        complaint: {
          timestamp,
          complaintFeedbackType: "abuse",
          complainedRecipients: [{ emailAddress }],
        },
      };
    case "delay":
      return {
        eventType: "DeliveryDelay",
        mail,
        deliveryDelay: {
          timestamp,
          delayType: "MailboxFull",
          delayedRecipients: [
            {
              emailAddress,
              status: "4.2.2",
              diagnosticCode: "smtp; 452 4.2.2 mailbox full",
            },
          ],
        },
      };
    case "delivery":
      return {
        eventType: "Delivery",
        mail,
        delivery: {
          timestamp,
          smtpResponse: "250 2.0.0 OK",
          recipients: [emailAddress],
        },
      };
  }
}
