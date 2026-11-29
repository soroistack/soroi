import { getRequestHeader } from "@tanstack/react-start/server";
import { env } from "~/platform/env";

// For changes that do not go through @soroi/auth, which checks the origin itself.
// A form on another site cannot send this site's Origin header.
export function isSameOrigin() {
  return getRequestHeader("origin") === new URL(env.BASE_URL).origin;
}
