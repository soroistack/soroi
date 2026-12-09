import type { SuiteWorkspace } from "@soroi/suite";

// Apps with translations pass `label`, which words the count in the person's language.
export type WorkspaceItemNoun = {
  one: string;
  other: string;
  label?: (count: number) => string;
};

export function workspaceItemLabel(count: number, noun: WorkspaceItemNoun) {
  if (noun.label) return noun.label(count);
  if (count === 0) return `No ${noun.other}`;
  return `${count} ${count === 1 ? noun.one : noun.other}`;
}

// When the current workspace has none of the app's items, returns the workspace with the most.
// The header then points there, because people often look in the wrong workspace.
export function workspaceWithItems(
  workspaces: SuiteWorkspace[],
  currentId: string | null,
) {
  const current = workspaces.find((workspace) => workspace.id === currentId);
  if (current?.itemCount !== 0) return null;
  let best: SuiteWorkspace | null = null;
  for (const workspace of workspaces) {
    if (!workspace.itemCount || workspace.id === currentId) continue;
    if (!best || workspace.itemCount > (best.itemCount ?? 0)) best = workspace;
  }
  return best;
}
