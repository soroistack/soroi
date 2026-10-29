export interface PlacementCandidate {
  id: string;
  maxWorkspaces: number;
  workspaceCount: number;
}

// Picks the project with the lowest fill ratio. Ratio, not count, so a bigger project takes a fair share.
// Ties go to the project with more free slots, then to the lower ID so the result is stable.
export function pickProjectForWorkspace<T extends PlacementCandidate>(
  candidates: readonly T[],
): T | null {
  let best: T | null = null;
  for (const candidate of candidates) {
    if (candidate.workspaceCount >= candidate.maxWorkspaces) continue;
    if (!best || compareLoad(candidate, best) < 0) best = candidate;
  }
  return best;
}

function compareLoad(a: PlacementCandidate, b: PlacementCandidate) {
  const ratio =
    a.workspaceCount / a.maxWorkspaces - b.workspaceCount / b.maxWorkspaces;
  if (ratio !== 0) return ratio;
  const free =
    b.maxWorkspaces - b.workspaceCount - (a.maxWorkspaces - a.workspaceCount);
  if (free !== 0) return free;
  return a.id.localeCompare(b.id);
}
