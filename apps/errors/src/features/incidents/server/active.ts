import type { IncidentImpact } from "~/features/incidents/statuses";
import type { CheckState, ShownState } from "~/features/monitors/states";
import type { StatusDbOrTx } from "~/platform/postgres";
import { and, inArray, lte, ne } from "drizzle-orm";
import { incident, incidentMonitor } from "~/features/incidents/server/schema";
import { isActive } from "~/features/incidents/statuses";
import { shownState } from "~/features/monitors/states";

export type ActiveIncident = {
  id: string;
  workspaceId: string;
  kind: string;
  impact: string;
  monitorIds: string[];
};

// Unresolved incidents and maintenance that runs now, with the monitors they cover.
export async function activeIncidents(
  db: StatusDbOrTx,
  workspaceIds: string[],
  now = new Date(),
): Promise<ActiveIncident[]> {
  if (workspaceIds.length === 0) return [];
  const rows = await db
    .select()
    .from(incident)
    .where(
      and(
        inArray(incident.workspaceId, workspaceIds),
        lte(incident.startsAt, now),
        ne(incident.status, "resolved"),
        ne(incident.status, "completed"),
      ),
    );
  const open = rows.filter((row) => isActive(row, now));
  if (open.length === 0) return [];
  const links = await db
    .select()
    .from(incidentMonitor)
    .where(
      inArray(
        incidentMonitor.incidentId,
        open.map((row) => row.id),
      ),
    );
  return open.map((row) => ({
    id: row.id,
    workspaceId: row.workspaceId,
    kind: row.kind,
    impact: row.impact,
    monitorIds: links
      .filter((link) => link.incidentId === row.id)
      .map((link) => link.monitorId),
  }));
}

// An incident without monitors covers every monitor of its workspace.
function covers(
  item: ActiveIncident,
  monitor: { id: string; workspaceId: string },
) {
  return (
    item.workspaceId === monitor.workspaceId &&
    (item.monitorIds.length === 0 || item.monitorIds.includes(monitor.id))
  );
}

export function inMaintenance(
  active: ActiveIncident[],
  monitor: { id: string; workspaceId: string },
) {
  return active.some(
    (item) => item.kind === "maintenance" && covers(item, monitor),
  );
}

export function shownStateOf(
  active: ActiveIncident[],
  monitor: { id: string; workspaceId: string; state: string; paused: boolean },
): ShownState {
  const impacts = active
    .filter((item) => item.kind === "incident" && covers(item, monitor))
    .map((item) => item.impact as IncidentImpact);
  const checkState = (monitor.paused ? "unknown" : monitor.state) as CheckState;
  return shownState(checkState, impacts, inMaintenance(active, monitor));
}
