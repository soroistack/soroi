import type {
  Address,
  MessageHead,
} from "~/features/inbound/server/parse-mail";
import { plainSubject } from "~/features/threads/server/file-message";

export interface DraftContent {
  to: string;
  cc: string;
  bcc: string;
  subject: string;
  text: string;
}

export type ComposeMode = "reply" | "replyAll" | "forward";

export const EMPTY_DRAFT: DraftContent = {
  to: "",
  cc: "",
  bcc: "",
  subject: "",
  text: "",
};

export function formatAddress({ name, address }: Address) {
  if (!name || name === address) return address;
  const plain = /^[\p{L}\p{N} .'-]+$/u.test(name);
  return `${plain ? name : `"${name.replace(/["\\]/g, "")}"`} <${address}>`;
}

const list = (people: Address[]) => people.map(formatAddress).join(", ");

function when(at: Date, timeZone: string) {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone,
    dateStyle: "medium",
    timeStyle: "short",
  }).format(at);
}

function prefixed(prefix: "Re" | "Fwd", subject: string) {
  const has =
    prefix === "Re" ? /^\s*(re|vs|sv|aw)\s*:/i : /^\s*(fwd?|ed|wg)\s*:/i;
  return has.test(subject) ? subject : `${prefix}: ${subject}`;
}

/** The start of an answer or a forward, with the original below. */
export function draftFrom(
  mode: ComposeMode,
  original: { head: MessageHead; text: string; at: Date; outgoing: boolean },
  own: Set<string>,
  timeZone: string,
): DraftContent {
  const { head, text, at, outgoing } = original;
  if (mode === "forward")
    return {
      ...EMPTY_DRAFT,
      subject: prefixed("Fwd", head.subject),
      text: [
        "",
        "",
        "---------- Forwarded message ---------",
        `From: ${formatAddress(head.from)}`,
        `Date: ${when(at, timeZone)}`,
        `Subject: ${head.subject}`,
        `To: ${list(head.to)}`,
        ...(head.cc.length > 0 ? [`Cc: ${list(head.cc)}`] : []),
        "",
        text,
      ].join("\n"),
    };
  const others = (people: Address[]) =>
    people.filter((person) => !own.has(person.address));
  // An answer to one's own mail goes to the people it went to.
  const to = outgoing
    ? head.to
    : head.replyTo.length > 0
      ? head.replyTo
      : [head.from];
  const everyone = mode === "replyAll";
  const cc = everyone
    ? others(outgoing ? head.cc : [...head.to, ...head.cc]).filter(
        (person) => !to.some((item) => item.address === person.address),
      )
    : [];
  return {
    ...EMPTY_DRAFT,
    to: list(to),
    cc: list(cc),
    subject: plainSubject(head.subject) ? prefixed("Re", head.subject) : "Re:",
    text: [
      "",
      "",
      `On ${when(at, timeZone)}, ${formatAddress(head.from)} wrote:`,
      ...text
        .split("\n")
        .map((line) => (line.startsWith(">") ? `>${line}` : `> ${line}`)),
    ].join("\n"),
  };
}
