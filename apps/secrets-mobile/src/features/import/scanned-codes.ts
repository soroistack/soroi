import type { ImportedCode } from "@soroi/secrets-crypto";
import {
  normalizeOtp,
  parseMigrationLink,
  parseOtp,
} from "@soroi/secrets-crypto";

const keyOf = (otp: string) => parseOtp(otp)?.secret.join(",") ?? otp;

/**
 * Adds the codes of one scanned QR code: a Google Authenticator export (`otpauth-migration://`)
 * or a single setup code (`otpauth://`). Codes already in the list are left out.
 */
export function addScanned(
  list: { codes: ImportedCode[]; skipped: number },
  text: string,
): { codes: ImportedCode[]; skipped: number } | null {
  let found: { codes: ImportedCode[]; skipped: number };
  if (/^otpauth-migration:/i.test(text)) {
    found = parseMigrationLink(text);
  } else if (/^otpauth:/i.test(text)) {
    const params = parseOtp(text);
    const otp = normalizeOtp(text);
    if (!params || !otp) return null;
    found = {
      codes: [{ otp, issuer: params.issuer, account: params.account }],
      skipped: 0,
    };
  } else {
    return null;
  }
  const known = new Set(list.codes.map((code) => keyOf(code.otp)));
  const fresh = found.codes.filter((code) => {
    const key = keyOf(code.otp);
    if (known.has(key)) return false;
    known.add(key);
    return true;
  });
  return {
    codes: [...list.codes, ...fresh],
    skipped: list.skipped + found.skipped,
  };
}
