import type { ApiDoc } from "~/features/api-doc/api-doc";
import { endpointKey } from "~/features/api-doc/api-doc";

// Tokens and keys with a known shape. An example answer may hold a made-up token, so it only counts
// when it looks complete.
const KNOWN_SECRETS = [
  /-----BEGIN [A-Z ]*PRIVATE KEY-----/,
  /\b(?:sk|rk)_live_[\w]{16,}/,
  /\bsk-(?:ant|proj)-[\w-]{20,}/,
  /\bgh[pousr]_[A-Za-z0-9]{36,}/,
  /\bgithub_pat_\w{50,}/,
  /\bglpat-[\w-]{20,}/,
  /\bxox[abprs]-[\w-]{20,}/,
  /\bAKIA[A-Z0-9]{16}\b/,
  /\bAIza[\w-]{35}/,
  /\beyJ[\w-]{15,}\.eyJ[\w-]{15,}\.[\w-]{20,}/,
];

const SECRET_HEADER =
  /^(?:proxy-)?authorization$|^cookie$|token|secret|api-?key|password/i;

function hasKnownSecret(value: unknown) {
  const text = typeof value === "string" ? value : JSON.stringify(value ?? "");
  return KNOWN_SECRETS.some((pattern) => pattern.test(text));
}

// "Bearer {{token}}" is fine, "Bearer 9f3c…" is not.
function hasLiteral(template: string) {
  const rest = template
    .replaceAll(/\{\{[^}]*\}\}/g, "")
    .replace(/^\s*(?:bearer|basic|token|digest|apikey)\b/i, "")
    // The names in "Cookie: session={{session}}; theme={{theme}}".
    .replaceAll(/[\w.-]+=(?=\s*(?:;|$))/g, "");
  return /[\w]/.test(rest);
}

/** The places that hold a real secret. A description with one is refused, never stored. */
export function findSecrets(doc: ApiDoc): string[] {
  const found: string[] = [];
  for (const [name, value] of Object.entries(doc.headers ?? {}))
    if (SECRET_HEADER.test(name) && hasLiteral(value))
      found.push(`headers.${name}`);
  for (const server of doc.servers ?? [])
    if (/^[a-z][\w+.-]*:\/\/[^/?#]*:[^/?#]*@/i.test(server.url))
      found.push(`the password in the address of server ${server.name ?? ""}`);

  const { endpoints = [], flows = [], ...rest } = doc;
  if (hasKnownSecret(rest)) found.push("the servers, headers or values");
  for (const endpoint of endpoints) {
    const literalHeader = endpoint.params?.some(
      (param) =>
        param.in === "header" &&
        /^(?:proxy-)?authorization$|^cookie$/i.test(param.name) &&
        param.example !== undefined &&
        hasLiteral(String(param.example)),
    );
    if (literalHeader || hasKnownSecret(endpoint))
      found.push(endpointKey(endpoint));
  }
  for (const flow of flows)
    if (hasKnownSecret(flow)) found.push(`the flow "${flow.name}"`);
  return found;
}
