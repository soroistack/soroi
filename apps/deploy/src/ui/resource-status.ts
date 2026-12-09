import type { MessageKey } from "~/features/i18n/messages";
export const RESOURCE_STATUSES = {
  running: { labelKey: "ui.status.running", tone: "ion" },
  starting: { labelKey: "ui.status.starting", tone: "flare" },
  stopping: { labelKey: "ui.status.stopping", tone: "flare" },
  off: { labelKey: "ui.status.off", tone: "neutral" },
  error: { labelKey: "ui.status.error", tone: "danger" },
  pending_approval: { labelKey: "ui.status.awaitingApproval", tone: "plasma" },
} as const satisfies Record<string, { labelKey: MessageKey; tone: string }>;

export type ResourceStatus = keyof typeof RESOURCE_STATUSES;
export type StatusTone = (typeof RESOURCE_STATUSES)[ResourceStatus]["tone"];
