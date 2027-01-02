import { createVerify } from "node:crypto";
import type { Db } from "~/platform/db";
import { z } from "zod/v4";
import {
  receivedNotificationSchema,
  receiveEmail,
} from "~/features/received/server/service";
import {
  applySesEvent,
  sesEventSchema,
} from "~/features/ses/server/ses-events";
import { db as defaultDb } from "~/platform/db";
import { env } from "~/platform/env";
import { readBody } from "~/platform/read-body";

const MAX_BYTES = 300_000;

const snsMessageSchema = z.object({
  Type: z.enum([
    "Notification",
    "SubscriptionConfirmation",
    "UnsubscribeConfirmation",
  ]),
  MessageId: z.string(),
  TopicArn: z.string(),
  Message: z.string(),
  Subject: z.string().optional(),
  Timestamp: z.string(),
  Token: z.string().optional(),
  SubscribeURL: z.string().optional(),
  SignatureVersion: z.string(),
  Signature: z.string(),
  SigningCertURL: z.string(),
});

export type SnsMessage = z.infer<typeof snsMessageSchema>;

// The signed fields, in the order AWS documents.
// https://docs.aws.amazon.com/sns/latest/dg/sns-verify-signature-of-message.html
export function snsTextToSign(message: SnsMessage) {
  const fields =
    message.Type === "Notification"
      ? (["Message", "MessageId", "Subject", "Timestamp", "TopicArn"] as const)
      : ([
          "Message",
          "MessageId",
          "SubscribeURL",
          "Timestamp",
          "Token",
          "TopicArn",
        ] as const);
  return [...fields, "Type" as const]
    .filter((field) => message[field] !== undefined)
    .map((field) => `${field}\n${message[field]}\n`)
    .join("");
}

/** Only SNS itself may serve the certificate and the confirm link. Anybody can sign with their own key. */
function isSnsUrl(value: string | undefined, path: RegExp): value is string {
  if (!value || !URL.canParse(value)) return false;
  const url = new URL(value);
  return (
    url.protocol === "https:" &&
    !url.port &&
    !url.username &&
    path.test(url.pathname) &&
    /^sns\.[a-z0-9-]+\.amazonaws\.com$/.test(url.hostname)
  );
}

const CERTIFICATE_PATH = /^\/SimpleNotificationService-[0-9a-f]+\.pem$/;

const certificates = new Map<string, string>();

async function fetchCertificate(url: string) {
  const known = certificates.get(url);
  if (known) return known;
  const response = await fetch(url, {
    redirect: "error",
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) throw new Error(`SNS certificate: ${response.status}`);
  const pem = await response.text();
  certificates.set(url, pem);
  return pem;
}

export type SnsDeps = {
  db: Db;
  fetchCertificate: (url: string) => Promise<string>;
  confirm: (url: string) => Promise<void>;
};

const defaults: SnsDeps = {
  db: defaultDb,
  fetchCertificate,
  async confirm(url) {
    const response = await fetch(url, {
      redirect: "error",
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) throw new Error(`SNS confirm: ${response.status}`);
  },
};

const refuse = (text: string, status = 403) => new Response(text, { status });

/** POST /api/ses/events. SNS brings SES events here. Nothing counts before the checks pass. */
export async function handleSnsRequest(
  request: Request,
  deps: SnsDeps = defaults,
) {
  if (!env.SES_SNS_TOPIC_ARN) return refuse("SES events are not set up.", 503);
  const body = await readBody(request, MAX_BYTES);
  if (body === null) return refuse("Too large.", 413);
  let message: SnsMessage;
  try {
    message = snsMessageSchema.parse(JSON.parse(body));
  } catch {
    return refuse("Not an SNS message.", 400);
  }
  if (message.TopicArn !== env.SES_SNS_TOPIC_ARN) return refuse("Wrong topic.");
  // Version 1 signs with SHA-1. The topic must be set to version 2.
  if (message.SignatureVersion !== "2")
    return refuse("Set SignatureVersion 2 on the topic.");
  if (!isSnsUrl(message.SigningCertURL, CERTIFICATE_PATH))
    return refuse("Wrong certificate.");
  const certificate = await deps.fetchCertificate(message.SigningCertURL);
  const signed = createVerify("RSA-SHA256")
    .update(snsTextToSign(message), "utf8")
    .verify(certificate, message.Signature, "base64");
  if (!signed) return refuse("Wrong signature.");

  if (message.Type === "SubscriptionConfirmation") {
    if (!isSnsUrl(message.SubscribeURL, /^\/$/))
      return refuse("Wrong confirm link.");
    await deps.confirm(message.SubscribeURL);
    return Response.json({ confirmed: true });
  }
  if (message.Type === "UnsubscribeConfirmation") {
    console.error("SNS stopped sending SES events to Send.");
    return Response.json({ ignored: true });
  }

  let content: unknown;
  try {
    content = JSON.parse(message.Message);
  } catch {
    // SES posts one plain text message when the event destination is made.
    return Response.json({ ignored: true });
  }
  const received = receivedNotificationSchema.safeParse(content);
  if (received.success)
    return Response.json({
      outcome: await receiveEmail(deps.db, received.data),
    });
  const event = sesEventSchema.safeParse(content);
  if (!event.success) {
    console.error("Unreadable SES event", z.prettifyError(event.error));
    return Response.json({ ignored: true });
  }
  return Response.json({ outcome: await applySesEvent(deps.db, event.data) });
}
