import type { ImportedCode } from "@soroi/secrets-crypto";
import {
  normalizeOtp,
  parseMigrationLink,
  parseOtp,
} from "@soroi/secrets-crypto";

/**
 * The codes in a scanned QR code or pasted text: a Google Authenticator export
 * (`otpauth-migration://`), a setup link (`otpauth://`) or a bare key. Null when it is none of these.
 */
export function codesFrom(
  text: string,
  names: { issuer?: string; account?: string } = {},
): { codes: ImportedCode[]; skipped: number } | null {
  const value = text.trim();
  if (/^otpauth-migration:/i.test(value)) {
    try {
      return parseMigrationLink(value);
    } catch {
      return null;
    }
  }
  // A bare key is at least 80 bits (16 characters), so a stray word is not taken for one.
  const bare = !/^otpauth:/i.test(value);
  if (bare && value.replace(/[\s=-]/g, "").length < 16) return null;
  const otp = normalizeOtp(value, names);
  const params = otp ? parseOtp(otp) : null;
  if (!otp || !params) return null;
  return {
    codes: [{ otp, issuer: params.issuer, account: params.account }],
    skipped: 0,
  };
}
