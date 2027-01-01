import { SECURITY_HEADERS } from "../../../../packages/suite/src/security-headers";

export const SECRETS_HEADERS: Record<string, string> = {
  ...SECURITY_HEADERS,
  "permissions-policy": "camera=(self), microphone=(), geolocation=()",
};
