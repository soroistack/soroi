import type { Page, Viewer } from "../app/types";

// currentWorkspace is the workspace of the page: the repo's owner, the workspace page itself, or else
// the viewer's personal workspace.
export function currentWorkspace(page: Page, viewer: Viewer): string {
  if ("repo" in page && page.repo) return page.repo.namespace;
  if (page.kind === "namespace") return page.data.namespace.slug;
  return viewer.username;
}
