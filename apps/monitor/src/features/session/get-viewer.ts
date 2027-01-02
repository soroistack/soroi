import { readFirstOpen, readPinnedApps } from "@soroi/suite";
import { createServerFn } from "@tanstack/react-start";
import { getRequestHeaders } from "@tanstack/react-start/server";
import { projectCounts } from "~/features/projects/server/workspace-counts";
import {
  colorFromHeaders,
  viewerFromHeaders,
  workspacesFromHeaders,
} from "~/platform/auth";
import { pool } from "~/platform/postgres";

// Route guards call this. Null means signed out.
export const getViewer = createServerFn().handler(async () => {
  const headers = getRequestHeaders();
  const viewer = await viewerFromHeaders(headers);
  if (!viewer) return null;
  const [workspaces, color, pinnedApps, firstOpen] = await Promise.all([
    workspacesFromHeaders(headers),
    colorFromHeaders(headers, viewer),
    readPinnedApps(pool, viewer.id),
    readFirstOpen(pool, viewer.id, "monitor"),
  ]);
  const counts = await projectCounts(
    workspaces.map((workspace) => workspace.id),
  );
  return {
    ...viewer,
    color,
    pinnedApps,
    firstOpen,
    workspaces: workspaces.map((workspace) => ({
      ...workspace,
      itemCount: counts.get(workspace.id) ?? 0,
    })),
  };
});

// The browser asks for this once per visit. The server render puts it in the query cache, so a
// click to another page waits for no request. Signing in and switching workspaces reload the page.
export const viewerQuery = {
  queryKey: ["viewer"],
  queryFn: () => getViewer(),
  staleTime: Infinity,
  gcTime: Infinity,
};
