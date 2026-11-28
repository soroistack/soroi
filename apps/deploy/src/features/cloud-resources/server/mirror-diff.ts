import type { ResourceFields } from "~/features/cloud-resources/server/resource-fields";
import {
  LABEL_MANAGED,
  LABEL_SYSTEM,
  LABEL_WORKSPACE,
} from "~/features/cloud-resources/server/resource-naming";

export interface KnownRow {
  id: string;
  hetznerId: string;
  workspaceId: string | null;
  syncedAt: Date;
  goneAt: Date | null;
  data: unknown;
}

export interface FetchedResource<T = unknown> {
  fields: ResourceFields;
  data: T;
}

export interface MirrorDiff<T = unknown> {
  // Rows whose data changed, or that came back after being marked gone.
  updates: {
    rowId: string;
    workspaceId: string | null;
    resource: FetchedResource<T>;
  }[];
  // Rows whose data did not change. Only syncedAt moves.
  unchanged: string[];
  gones: string[];
  adoptions: { workspaceId: string | null; resource: FetchedResource<T> }[];
}

// Compares one kind's mirror rows of a project with a fresh Hetzner list.
// listedAt is the time before the list request. Rows written after it are newer than the
// list, so the diff leaves them alone. This stops a sync from undoing a parallel operation.
export function diffMirror<T>(input: {
  known: readonly KnownRow[];
  fetched: readonly FetchedResource<T>[];
  placedWorkspaceIds: ReadonlySet<string>;
  listedAt: Date;
}): MirrorDiff<T> {
  const { known, fetched, placedWorkspaceIds, listedAt } = input;
  const knownById = new Map(known.map((row) => [row.hetznerId, row]));
  const seen = new Set<string>();
  const diff: MirrorDiff<T> = {
    updates: [],
    unchanged: [],
    gones: [],
    adoptions: [],
  };

  for (const resource of fetched) {
    const { hetznerId, labels } = resource.fields;
    seen.add(hetznerId);
    const row = knownById.get(hetznerId);
    if (row) {
      if (row.syncedAt >= listedAt) continue;
      if (row.goneAt === null && sameData(row.data, resource.data)) {
        diff.unchanged.push(row.id);
      } else {
        diff.updates.push({
          rowId: row.id,
          workspaceId: row.workspaceId,
          resource,
        });
      }
      continue;
    }
    const owner = ownerFromLabels(labels, placedWorkspaceIds);
    if (owner)
      diff.adoptions.push({ workspaceId: owner.workspaceId, resource });
  }

  for (const row of known) {
    if (row.goneAt !== null || seen.has(row.hetznerId)) continue;
    if (row.syncedAt < listedAt) diff.gones.push(row.id);
  }
  return diff;
}

// Only resources Dokkr labelled are adopted. A workspace label counts only when that
// workspace is placed in the listed project, so a copied label cannot claim a resource.
function ownerFromLabels(
  labels: Record<string, string>,
  placedWorkspaceIds: ReadonlySet<string>,
): { workspaceId: string | null } | null {
  if (labels[LABEL_MANAGED] !== "true") return null;
  if (labels[LABEL_SYSTEM] !== undefined) return { workspaceId: null };
  const workspaceId = labels[LABEL_WORKSPACE];
  if (workspaceId !== undefined && placedWorkspaceIds.has(workspaceId)) {
    return { workspaceId };
  }
  return null;
}

// Postgres jsonb does not keep key order, so both sides are compared with sorted keys.
function sameData(stored: unknown, fresh: unknown) {
  return sortedJson(stored) === sortedJson(fresh);
}

function sortedJson(value: unknown): string {
  return JSON.stringify(value, (_key, item: unknown) =>
    item && typeof item === "object" && !Array.isArray(item)
      ? Object.fromEntries(
          Object.entries(item).sort(([a], [b]) => (a < b ? -1 : 1)),
        )
      : item,
  );
}
