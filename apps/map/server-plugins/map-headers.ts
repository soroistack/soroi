import { SECURITY_HEADERS } from "../../../packages/suite/src/security-headers";

// The suite headers, except that Map may ask for the location ("My location", navigation).
export const MAP_HEADERS: Record<string, string> = {
  ...SECURITY_HEADERS,
  "permissions-policy": "camera=(), microphone=(), geolocation=(self)",
};
