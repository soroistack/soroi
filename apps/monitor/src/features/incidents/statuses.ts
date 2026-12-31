export type IncidentKind = "incident" | "maintenance";

export const INCIDENT_STATUSES = [
  "investigating",
  "identified",
  "monitoring",
  "resolved",
] as const;

export const MAINTENANCE_STATUSES = [
  "scheduled",
  "in_progress",
  "completed",
] as const;

export type IncidentStatus = (typeof INCIDENT_STATUSES)[number];
export type MaintenanceStatus = (typeof MAINTENANCE_STATUSES)[number];
export type AnyStatus = IncidentStatus | MaintenanceStatus;

export const INCIDENT_IMPACTS = ["degraded", "down"] as const;
export type IncidentImpact = (typeof INCIDENT_IMPACTS)[number];

export const STATUS_LABELS: Record<AnyStatus, string> = {
  investigating: "Investigating",
  identified: "Identified",
  monitoring: "Monitoring",
  resolved: "Resolved",
  scheduled: "Scheduled",
  in_progress: "In progress",
  completed: "Completed",
};

export const IMPACT_LABELS: Record<IncidentImpact, string> = {
  degraded: "Degraded",
  down: "Down",
};

export function statusesOf(kind: IncidentKind): readonly AnyStatus[] {
  return kind === "incident" ? INCIDENT_STATUSES : MAINTENANCE_STATUSES;
}

export function isFinal(status: string) {
  return status === "resolved" || status === "completed";
}

// Maintenance follows its window unless an update said "completed" or "in progress" early.
export function currentStatus(
  item: {
    kind: string;
    status: string;
    startsAt: Date;
    endsAt: Date | null;
  },
  now: Date,
): AnyStatus {
  if (item.kind === "incident" || isFinal(item.status)) {
    return item.status as AnyStatus;
  }
  if (item.endsAt && now >= item.endsAt) return "completed";
  if (item.status === "in_progress" || now >= item.startsAt) {
    return "in_progress";
  }
  return "scheduled";
}

// Open: an unresolved incident, or maintenance that is running now.
export function isActive(item: Parameters<typeof currentStatus>[0], now: Date) {
  const status = currentStatus(item, now);
  return item.kind === "incident"
    ? status !== "resolved"
    : status === "in_progress";
}
