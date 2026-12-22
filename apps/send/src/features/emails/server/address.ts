import { domainToASCII } from "node:url";

export type Mailbox = { name: string; address: string };

const LOCAL_PART =
  /^[a-z0-9!#$%&'*+/=?^_`{|}~-]+(\.[a-z0-9!#$%&'*+/=?^_`{|}~-]+)*$/i;
const DOMAIN =
  /^(?=.{4,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z][a-z0-9-]{0,61}[a-z0-9]$/;
const CONTROL = /\p{Cc}/u;

/** A domain in the form DNS uses, or null: "Müük.ee." gives its xn-- form. */
export function normalizeDomain(value: string) {
  const name = domainToASCII(value.trim().replace(/\.$/, "").toLowerCase());
  return DOMAIN.test(name) ? name : null;
}

/** Reads "Mari Tamm <mari@example.com>" or a bare address. Null when it is not exactly one mailbox. */
export function parseMailbox(value: string): Mailbox | null {
  if (CONTROL.test(value) || value.length > 500) return null;
  const match = /^([^<>]*)<([^<>]+)>\s*$/.exec(value);
  const address = (match ? match[2]! : value).trim();
  const at = address.lastIndexOf("@");
  const local = address.slice(0, at);
  if (at < 1 || local.length > 64 || !LOCAL_PART.test(local)) return null;
  const domain = normalizeDomain(address.slice(at + 1));
  if (!domain) return null;
  const name = (match?.[1] ?? "")
    .trim()
    .replace(/^"(.*)"$/, "$1")
    .replace(/\\(.)/g, "$1");
  return { name, address: `${local}@${domain}` };
}

export function formatMailbox({ name, address }: Mailbox) {
  return name ? `${name} <${address}>` : address;
}

/** The form an address has in the suppression list, so "Mari@Example.com" is found too. */
export function addressKey(value: string) {
  return (parseMailbox(value)?.address ?? value).trim().toLowerCase();
}

/** Every address an e-mail goes to, once each. */
export function recipientsOf(mail: {
  to: string[];
  cc: string[];
  bcc: string[];
}) {
  const byKey = new Map<string, string>();
  for (const item of [...mail.to, ...mail.cc, ...mail.bcc]) {
    const box = parseMailbox(item);
    if (box) byKey.set(box.address.toLowerCase(), box.address);
  }
  return [...byKey.values()];
}
