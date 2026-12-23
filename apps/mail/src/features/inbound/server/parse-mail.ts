import type { AddressObject, Attachment, ParsedMail } from "mailparser";
import { simpleParser } from "mailparser";
import { htmlText } from "~/features/mail-html/server/html-text";

export interface Address {
  name: string;
  address: string;
}

/** What a message says about itself. Stored as sealed JSON. */
export interface MessageHead {
  from: Address;
  to: Address[];
  cc: Address[];
  /** Only in the person's own messages. */
  bcc: Address[];
  replyTo: Address[];
  subject: string;
  messageId: string | null;
  references: string[];
}

export interface MessageFile {
  name: string;
  type: string;
  size: number;
  /** For images inside the HTML (cid:). */
  contentId: string | null;
  /** Shown inside the HTML, so not listed as an attachment. */
  inline: boolean;
}

export interface ParsedMessage {
  head: MessageHead;
  text: string;
  html: string | null;
  files: MessageFile[];
  date: Date | null;
  /** Google Takeout adds these two. */
  gmailThreadId: string | null;
  gmailLabels: string[];
}

const MAX_TEXT = 500_000;
const MAX_PEOPLE = 200;
// Line breaks, control characters, and marks that turn the reading direction ("exe.fdp" for "pdf.exe").
const UNSAFE_IN_LINE = /[\s\p{Cc}\u{202a}-\u{202e}\u{2066}-\u{2069}]+/gu;

const parse = (raw: Buffer) =>
  simpleParser(raw, {
    // html-text.ts and clean-html.ts do this work here.
    skipHtmlToText: true,
    skipTextToHtml: true,
    skipTextLinks: true,
    keepCidLinks: true,
  });

const oneLine = (value: string) => value.replace(UNSAFE_IN_LINE, " ").trim();

function addresses(value: AddressObject | AddressObject[] | undefined) {
  const objects = value ? (Array.isArray(value) ? value : [value]) : [];
  return objects
    .flatMap((object) => object.value)
    .flatMap((entry) => entry.group ?? [entry])
    .filter((entry) => entry.address)
    .slice(0, MAX_PEOPLE)
    .map((entry) => ({
      name: oneLine(entry.name ?? ""),
      address: oneLine(entry.address!).toLowerCase(),
    }));
}

const cleanId = (id: string) => id.trim().replace(/^<|>$/g, "").trim();

function headerText(mail: ParsedMail, name: string) {
  const value = mail.headers.get(name);
  return typeof value === "string" ? value : null;
}

function nameless(file: Attachment) {
  if (file.contentType === "message/rfc822") return "Forwarded message.eml";
  if (file.contentType === "text/calendar") return "invite.ics";
  return "Attachment";
}

function describe(file: Attachment, html: string | null): MessageFile {
  const contentId = file.cid ?? null;
  return {
    name: oneLine(file.filename ?? "").slice(0, 200) || nameless(file),
    type: file.contentType,
    size: file.size,
    contentId,
    inline: Boolean(
      contentId &&
      file.contentType.startsWith("image/") &&
      html?.includes(`cid:${contentId}`),
    ),
  };
}

export async function parseMessage(raw: Buffer): Promise<ParsedMessage> {
  const mail = await parse(raw);
  const html = mail.html || null;
  const references = [
    ...(typeof mail.references === "string"
      ? mail.references.split(/\s+/)
      : (mail.references ?? [])),
    ...(mail.inReplyTo ? mail.inReplyTo.split(/\s+/) : []),
  ].map(cleanId);
  return {
    head: {
      from: addresses(mail.from)[0] ?? { name: "", address: "" },
      to: addresses(mail.to),
      cc: addresses(mail.cc),
      bcc: addresses(mail.bcc),
      replyTo: addresses(mail.replyTo),
      subject: oneLine(mail.subject ?? "").slice(0, 1000),
      messageId: mail.messageId ? cleanId(mail.messageId) : null,
      // The newest ones matter when a long list is cut.
      references: [...new Set(references)].filter(Boolean).slice(-50),
    },
    text: (mail.text || (html ? htmlText(html) : ""))
      .slice(0, MAX_TEXT)
      .trimEnd(),
    html,
    files: mail.attachments.map((file) => describe(file, html)),
    date: mail.date && !Number.isNaN(mail.date.getTime()) ? mail.date : null,
    gmailThreadId: hexId(headerText(mail, "x-gm-thrid")),
    gmailLabels: labelsOf(headerText(mail, "x-gmail-labels")),
  };
}

/** Takeout writes Gmail's ids as decimals, the Gmail API as hex. */
export function hexId(decimal: string | null | undefined) {
  const digits = decimal?.trim();
  return digits && /^\d{1,20}$/.test(digits)
    ? BigInt(digits).toString(16)
    : null;
}

// A comma-separated list. A label with a comma in it is in quotes.
function labelsOf(header: string | null) {
  return (header?.match(/"(?:[^"]|"")*"|[^,]+/g) ?? [])
    .map((label) => oneLine(label).replace(/^"|"$/g, "").replaceAll('""', '"'))
    .filter(Boolean);
}

/** The bytes of the files, in the order of `files` of the same message. */
export async function messageFiles(raw: Buffer) {
  return (await parse(raw)).attachments.map((file) => file.content);
}
