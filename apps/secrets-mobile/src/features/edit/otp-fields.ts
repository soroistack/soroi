import type { ItemData } from "@soroi/secrets-crypto";
import { normalizeOtp } from "@soroi/secrets-crypto";

/**
 * Turns typed 2FA keys into `otpauth://` links, as the web app does, and drops empty ones.
 * A value the person did not change stays as it is. Null when a new value is no setup key.
 */
export function withOtpLinks(
  data: ItemData,
  original: ItemData | null,
): ItemData | null {
  const fields: ItemData["fields"] = [];
  for (const field of data.fields) {
    const before = original?.fields.find((old) => old.id === field.id);
    if (field.type !== "totp" || field.value === before?.value) {
      fields.push(field);
    } else if (field.value.trim()) {
      const value = normalizeOtp(field.value, {
        issuer: data.name,
        account: data.username,
      });
      if (!value) return null;
      fields.push({ ...field, value });
    }
  }
  return { ...data, fields };
}
