import type { MessageKey } from "~/features/i18n/messages";
import type { ResourceStatus } from "~/ui/resource-status";
import { serverDotStatus } from "~/features/servers/servers";

// The status dot of a row in "Your setup". Each resource kind names its states differently.
export function setupDotStatus(
  group: "servers" | "databases" | "domains" | "storage",
  status: string,
): ResourceStatus {
  if (group === "servers") return serverDotStatus(status);
  switch (status) {
    case "available":
    case "ready":
    case "active":
    case "running":
      return "running";
    case "provisioning":
    case "creating":
    case "restoring":
    case "initializing":
    case "pending_delegation":
    case "updating":
      return "starting";
    case "deleting":
      return "stopping";
    case "failed":
    case "error":
    case "degraded":
      return "error";
    default:
      return "off";
  }
}

export const SETUP_STATUS_LABELS: Record<string, MessageKey> = {
  pending_delegation: "home.setupStatus.pendingDelegation",
  provisioning: "home.setupStatus.provisioning",
  available: "home.setupStatus.available",
  active: "home.setupStatus.active",
};

// "web" becomes "web-1", or the first "web-N" nobody uses yet.
export function nextFreeName(base: string, taken: readonly string[]) {
  const names = new Set(taken);
  for (let n = 1; n < 1000; n += 1) {
    const name = `${base}-${n}`;
    if (!names.has(name)) return name;
  }
  return `${base}-${Date.now().toString(36)}`;
}
