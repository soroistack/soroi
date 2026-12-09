export const RESOURCE_STATUSES = {
  running: { label: "Running", tone: "ion" },
  starting: { label: "Starting", tone: "flare" },
  stopping: { label: "Stopping", tone: "flare" },
  off: { label: "Off", tone: "neutral" },
  error: { label: "Error", tone: "danger" },
  pending_approval: { label: "Awaiting approval", tone: "plasma" },
} as const;

export type ResourceStatus = keyof typeof RESOURCE_STATUSES;
export type StatusTone = (typeof RESOURCE_STATUSES)[ResourceStatus]["tone"];
