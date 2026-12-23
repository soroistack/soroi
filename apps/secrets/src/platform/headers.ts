import { SECURITY_HEADERS } from "../../../../packages/suite/src/security-headers";

// The suite headers, except that Secrets may use the camera to scan 2FA QR codes.
export const SECRETS_HEADERS: Record<string, string> = {
  ...SECURITY_HEADERS,
  "permissions-policy": "camera=(self), microphone=(), geolocation=()",
};
