import type { ParsedMessage } from "~/features/inbound/server/parse-mail";
import type { SenderCheck } from "~/features/inbound/server/sender-check";
import type { Mailbox } from "~/features/mailbox/server/schema";
import type { ForwardingRequest } from "~/features/mailbox/server/service";
import type { Db } from "~/platform/db";
import { TRPCError } from "@trpc/server";
import { Parser } from "htmlparser2";
import { googleUrl } from "~/features/google/server/hosts";
import { publish } from "~/features/live/server/live-bus";
import {
  forwardingOf,
  googleOf,
  setForwarding,
} from "~/features/mailbox/server/service";
import { env } from "~/platform/env";

const SENDER = "forwarding-noreply@google.com";
const HOSTS = new Set(["mail.google.com", "mail-settings.google.com"]);
// The mail also has a "uf-" link, which cancels the request.
const CONFIRM_LINK =
  /https:\/\/mail(?:-settings)?\.google\.com\/mail\/(?:u\/\d+\/)?vf-[^\s"'<>\]]+/;

/** Reads the mail Google sends to a new forwarding address. Null for every other mail. */
export function readForwardingRequest(
  parsed: ParsedMessage,
): ForwardingRequest | null {
  if (parsed.head.from.address !== SENDER) return null;
  const { subject } = parsed.head;
  const all = `${subject}\n${parsed.text}`;
  const email = all
    .match(/[^\s<>()":,;]+@[^\s<>()":,;]+\.[a-z]{2,}/gi)
    ?.find(
      (address) =>
        !address.toLowerCase().endsWith(`@${env.MAIL_INBOUND_DOMAIN}`) &&
        !address.toLowerCase().endsWith("@google.com"),
    );
  const code = /\(#(\d{6,12})\)/.exec(subject) ?? /\b(\d{8,10})\b/.exec(all);
  const link =
    CONFIRM_LINK.exec(parsed.text) ?? CONFIRM_LINK.exec(parsed.html ?? "");
  if (!email || (!code && !link)) return null;
  return {
    email: email.toLowerCase(),
    code: code?.[1] ?? null,
    link: link?.[0].replaceAll("&amp;", "&") ?? null,
    confirmed: false,
  };
}

/** Takes Google's confirmation mail out of the stream. Returns whether this was one. */
export async function catchForwardingRequest(
  db: Db,
  box: Mailbox,
  parsed: ParsedMessage,
  check: SenderCheck,
) {
  // Anyone can write that sender name. In production only a mail that Google signed counts.
  if (env.APP_ENV === "production" && !check.signedBy.includes("google.com"))
    return false;
  const request = readForwardingRequest(parsed);
  if (!request) return false;
  await setForwarding(db, box, request);
  publish(box.id, {});
  // The person proved that this Gmail is theirs by connecting it, so nothing is left to ask.
  if (googleOf(box)?.email === request.email)
    await openLink(db, box, request).catch((error: unknown) =>
      console.error("Google did not take the forwarding confirmation", error),
    );
  return true;
}

/** For the Confirm button. */
export async function confirmForwarding(db: Db, box: Mailbox) {
  const request = forwardingOf(box);
  if (!request?.link)
    throw new TRPCError({
      code: "NOT_FOUND",
      message: "Google has not sent a confirmation link yet.",
    });
  try {
    await openLink(db, box, request);
  } catch (error) {
    console.error("Google did not take the forwarding confirmation", error);
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: "Google did not take it. Type the code into Gmail instead.",
    });
  }
}

/** The first POST form of a page: where it goes and its hidden fields. */
function readForm(html: string) {
  const fields = new URLSearchParams();
  let action: string | null = null;
  let inside = false;
  const parser = new Parser({
    onopentag(name, attributes) {
      if (name === "form" && action === null) {
        inside = attributes.method?.toLowerCase() === "post";
        if (inside) action = attributes.action ?? "";
      }
      if (inside && name === "input" && attributes.name)
        fields.append(attributes.name, attributes.value ?? "");
    },
    onclosetag(name) {
      if (name === "form") inside = false;
    },
  });
  parser.end(html);
  return action === null ? null : { action: action as string, fields };
}

// Google's link opens a page with a Confirm button, so the server opens the page and sends its form.
async function openLink(db: Db, box: Mailbox, request: ForwardingRequest) {
  const link = new URL(request.link!);
  if (!HOSTS.has(link.host)) throw new Error("Not a link of Google.");
  const page = await fetch(googleUrl(link.href), {
    signal: AbortSignal.timeout(15_000),
  });
  if (!page.ok) throw new Error(`The page answered ${page.status}.`);
  const form = readForm(await page.text());
  if (form) {
    const target = new URL(form.action, link);
    if (!HOSTS.has(target.host)) throw new Error("Not a form of Google.");
    const cookies = page.headers
      .getSetCookie()
      .map((line) => line.split(";")[0]);
    const answer = await fetch(googleUrl(target.href), {
      method: "POST",
      body: form.fields,
      headers: { cookie: cookies.join("; ") },
      signal: AbortSignal.timeout(15_000),
    });
    if (!answer.ok) throw new Error(`The form answered ${answer.status}.`);
  }
  await setForwarding(db, box, { ...request, confirmed: true });
  publish(box.id, {});
}
