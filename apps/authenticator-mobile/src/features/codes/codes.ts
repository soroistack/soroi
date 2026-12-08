import type { ImportedCode } from "@soroi/secrets-crypto";
import { fromUtf8, openSym, parseOtp, sealSym } from "@soroi/secrets-crypto";

/** One 2FA code. `otp` is the otpauth:// link, the same value a Secrets `totp` field holds. */
export type Code = {
  id: string;
  otp: string;
  issuer: string;
  account: string;
  addedAt: string;
};

// The local file: the codes as JSON, sealed with a random key that only this phone's secure store holds.
const CONTEXT = "authenticator-codes:v1";

export const sealCodes = (key: Uint8Array, codes: Code[]) =>
  sealSym(key, JSON.stringify({ version: 1, codes }), CONTEXT);

export function openCodes(key: Uint8Array, blob: string): Code[] {
  const data = JSON.parse(fromUtf8(openSym(key, blob, CONTEXT))) as {
    codes?: Code[];
  };
  return data.codes ?? [];
}

const keyOf = (otp: string) => parseOtp(otp)?.secret.join(",") ?? otp;

/** Adds codes the list does not have yet (same key). Returns the new list and how many were added. */
export function addCodes(
  list: Code[],
  imported: ImportedCode[],
  newId: () => string,
  now = new Date(),
) {
  const known = new Set(list.map((code) => keyOf(code.otp)));
  const added: Code[] = [];
  for (const code of imported) {
    const key = keyOf(code.otp);
    if (known.has(key)) continue;
    known.add(key);
    added.push({
      id: newId(),
      otp: code.otp,
      issuer: code.issuer,
      account: code.account,
      addedAt: now.toISOString(),
    });
  }
  return { list: [...list, ...added], added: added.length };
}

export function searchCodes(list: Code[], query: string) {
  const needle = query.trim().toLowerCase();
  const sorted = [...list].sort((a, b) =>
    (a.issuer || a.account).localeCompare(b.issuer || b.account),
  );
  if (!needle) return sorted;
  return sorted.filter((code) =>
    `${code.issuer} ${code.account}`.toLowerCase().includes(needle),
  );
}
