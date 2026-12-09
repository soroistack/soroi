import { SECURITY_HEADERS } from "../../../../packages/suite/src/security-headers";

// The suite headers turn the camera and the microphone off. Meet needs them, and screen share,
// on its own pages only.
export const MEET_HEADERS: Record<string, string> = {
  ...SECURITY_HEADERS,
  "permissions-policy":
    "camera=(self), microphone=(self), display-capture=(self), geolocation=()",
};
