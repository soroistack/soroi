import type { Entry, Project, Recent } from "~/features/sync/types";

/**
 * The last different things the person worked on, newest first. The phone's own entries come before
 * the server's list, so work started offline is there at once.
 */
export function recentOf(
  entries: Entry[],
  fromServer: Recent[],
  projects: Project[],
  limit = 8,
): Recent[] {
  const open = new Set(
    projects.filter((item) => !item.archived).map((item) => item.id),
  );
  const found = new Map<string, Recent>();
  for (const { description, projectId } of [...entries, ...fromServer]) {
    if (!description && !projectId) continue;
    if (projectId && !open.has(projectId)) continue;
    const key = `${projectId} ${description}`;
    if (!found.has(key)) found.set(key, { description, projectId });
  }
  return [...found.values()].slice(0, limit);
}
