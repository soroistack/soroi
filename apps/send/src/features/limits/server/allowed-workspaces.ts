import { env } from "~/platform/env";

const allowed = env.SEND_WORKSPACES.split(",")
  .map((id) => id.trim())
  .filter(Boolean);

/** Every workspace shares one SES account, so production sends only for the listed ones. */
export function mayUseSend(workspaceId: string) {
  return (
    env.APP_ENV !== "production" ||
    allowed.includes("*") ||
    allowed.includes(workspaceId)
  );
}
