import { z } from "zod/v4";
import {
  formatMailbox,
  parseMailbox,
  recipientsOf,
} from "~/features/emails/server/address";

// The body of POST /emails. Field names and limits follow Resend's API, so an app can switch
// by changing the base URL and the key.
// https://resend.com/docs/api-reference/emails/send-email

export const MAX_RECIPIENTS = 50;
export const MAX_ATTACHMENT_BYTES = 15 * 1024 * 1024;
const MAX_SCHEDULE_DAYS = 30;

// Headers that Send or SES sets. X-SES-* headers could pick another configuration set and
// hide bounces from us.
const OWN_HEADERS = new Set([
  "from",
  "sender",
  "to",
  "cc",
  "bcc",
  "reply-to",
  "return-path",
  "subject",
  "date",
  "message-id",
  "mime-version",
  "dkim-signature",
  "received",
]);
const isOwnHeader = (name: string) =>
  OWN_HEADERS.has(name) || /^(content-|x-ses-|resent-|arc-)/.test(name);

const mailbox = z.string().transform((value, ctx) => {
  const box = parseMailbox(value);
  if (!box) {
    ctx.addIssue({
      code: "custom",
      message:
        "Give one e-mail address, like mari@example.com or Mari <mari@example.com>.",
    });
    return z.NEVER;
  }
  return formatMailbox(box);
});

const mailboxes = z
  .union([z.string(), z.array(z.string())])
  .nullish()
  .transform((value) =>
    value === null || value === undefined ? [] : [value].flat(),
  )
  .pipe(z.array(mailbox).max(MAX_RECIPIENTS));

// The Resend SDK sends a Buffer as base64 text or as { type: "Buffer", data: [...] }.
const fileContent = z
  .union([
    z.base64(),
    z.object({
      type: z.literal("Buffer"),
      data: z.array(z.number().int().min(0).max(255)),
    }),
  ])
  .transform((value) =>
    typeof value === "string"
      ? Buffer.from(value, "base64")
      : Buffer.from(value.data),
  );

const oneLine = (max: number) =>
  z
    .string()
    .max(max)
    .refine((value) => !/\p{Cc}/u.test(value), "Line breaks do not fit here.")
    .refine(
      (value) => !/\p{Cs}/u.test(value),
      "The text has a broken character.",
    );

// Postgres cannot store the NUL character.
const bodyText = (max: number) =>
  z
    .string()
    .max(max)
    .refine((value) => !value.includes("\0"), "Take out the NUL character.");

const attachment = z
  .object({
    filename: oneLine(255).min(1),
    content: fileContent.optional(),
    path: z.unknown().optional(),
    content_type: z
      .string()
      .regex(/^[\w.+-]+\/[\w.+-]+$/)
      .nullish(),
    content_id: oneLine(128)
      .regex(/^[^<>\s]+$/)
      .nullish(),
  })
  .transform((value, ctx) => {
    if (!value.content) {
      ctx.addIssue({
        code: "custom",
        message:
          value.path === undefined
            ? "Give the content in base64."
            : "path is not supported. Read the file yourself and give its content in base64.",
      });
      return z.NEVER;
    }
    return {
      filename: value.filename,
      content: value.content,
      contentType: value.content_type ?? null,
      contentId: value.content_id ?? null,
    };
  });

const tagText = z.string().regex(/^[A-Za-z0-9_-]{1,256}$/, {
  message: "A tag takes 1 to 256 letters, digits, _ and -.",
});

const scheduledAt = z.string().transform((value, ctx) => {
  const parsed = z.iso.datetime({ offset: true }).safeParse(value);
  const at = parsed.success ? new Date(parsed.data) : null;
  if (!at || at.getTime() > Date.now() + MAX_SCHEDULE_DAYS * 86_400_000) {
    ctx.addIssue({
      code: "custom",
      message: `Give an ISO time at most ${MAX_SCHEDULE_DAYS} days ahead, like 2027-01-15T09:00:00Z.`,
    });
    return z.NEVER;
  }
  return at;
});

export const emailInputSchema = z
  .object({
    from: mailbox,
    to: mailboxes.refine((list) => list.length > 0, "Give a recipient."),
    cc: mailboxes,
    bcc: mailboxes,
    reply_to: mailboxes,
    subject: oneLine(998),
    text: bodyText(1_000_000).nullish(),
    html: bodyText(2_000_000).nullish(),
    headers: z
      .record(
        z
          .string()
          .max(100)
          .regex(/^[A-Za-z0-9-]+$/),
        oneLine(2000),
      )
      .refine((value) => Object.keys(value).length <= 30, "At most 30 headers.")
      .refine(
        (value) =>
          !Object.keys(value).some((name) => isOwnHeader(name.toLowerCase())),
        "One of these headers is set by Soroi Send. Leave it out.",
      )
      .nullish(),
    tags: z
      .array(z.object({ name: tagText, value: tagText }))
      .max(50)
      .nullish(),
    attachments: z.array(attachment).max(20).nullish(),
    scheduled_at: scheduledAt.nullish(),
    // Not in Resend's API. For newsletters: rather lost than sent twice.
    send_once: z.boolean().nullish(),
    template: z
      .undefined("Templates are not supported yet. Send html or text.")
      .optional(),
    topic_id: z.undefined("Topics are not supported.").optional(),
  })
  .refine((value) => value.html || value.text, {
    path: ["html"],
    message: "Give html or text.",
  })
  .refine((value) => recipientsOf(value).length <= MAX_RECIPIENTS, {
    path: ["to"],
    message: `One e-mail goes to at most ${MAX_RECIPIENTS} addresses.`,
  })
  .refine(
    (value) =>
      (value.attachments ?? []).reduce(
        (sum, item) => sum + item.content.length,
        0,
      ) <= MAX_ATTACHMENT_BYTES,
    { path: ["attachments"], message: "Attachments can be 15 MB together." },
  );

export type EmailInput = z.infer<typeof emailInputSchema>;
