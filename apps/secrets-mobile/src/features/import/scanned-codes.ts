import type { ExportPart, ImportedCode } from "@soroi/secrets-crypto";
import {
  normalizeOtp,
  otpKey,
  parseMigrationLink,
  parseOtp,
} from "@soroi/secrets-crypto";

export type ScannedCodes = {
  codes: ImportedCode[];
  skipped: number;
  parts: ExportPart[];
};

export const NOTHING_SCANNED: ScannedCodes = {
  codes: [],
  skipped: 0,
  parts: [],
};

function read(text: string): ScannedCodes | null {
  if (/^otpauth-migration:/i.test(text)) {
    try {
      const { codes, skipped, part } = parseMigrationLink(text);
      return { codes, skipped, parts: part ? [part] : [] };
    } catch {
      return null;
    }
  }
  if (!/^otpauth:/i.test(text)) return null;
  const params = parseOtp(text);
  const otp = normalizeOtp(text);
  if (!params || !otp) return null;
  const { issuer, account } = params;
  return { codes: [{ otp, issuer, account }], skipped: 0, parts: [] };
}

/**
 * Adds the codes of one scanned QR code: a Google Authenticator export (`otpauth-migration://`)
 * or a single setup code (`otpauth://`). Codes already in the list are left out.
 */
export function addScanned(
  list: ScannedCodes,
  text: string,
): ScannedCodes | null {
  const found = read(text);
  if (!found) return null;
  const known = new Set(list.codes.map((code) => otpKey(code.otp)));
  const fresh = found.codes.filter((code) => {
    const key = otpKey(code.otp);
    if (known.has(key)) return false;
    known.add(key);
    return true;
  });
  return {
    codes: [...list.codes, ...fresh],
    skipped: list.skipped + found.skipped,
    parts: [...list.parts, ...found.parts],
  };
}

/** The value for the 2FA field of one item, from one scanned QR code. */
export function singleCode(text: string): { otp: string } | { error: string } {
  const found = read(text);
  if (!found) return { error: "That QR code is not a 2FA code." };
  const [code] = found.codes;
  if (!code || found.codes.length > 1) {
    return {
      error: `That QR code holds ${found.codes.length} codes. Use Import 2FA codes in Settings.`,
    };
  }
  return { otp: code.otp };
}
