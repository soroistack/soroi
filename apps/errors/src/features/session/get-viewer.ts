import { createServerFn } from "@tanstack/react-start";
import { getRequestHeaders } from "@tanstack/react-start/server";
import { viewerFromHeaders, workspacesFromHeaders } from "~/platform/auth";

// Route guards call this. Null means signed out.
export const getViewer = createServerFn().handler(async () => {
  const headers = getRequestHeaders();
  const viewer = await viewerFromHeaders(headers);
  if (!viewer) return null;
  return { ...viewer, workspaces: await workspacesFromHeaders(headers) };
});
