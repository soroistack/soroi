import { createServerFn } from "@tanstack/react-start";
import { getRequestHeaders } from "@tanstack/react-start/server";
import {
  colorFromHeaders,
  viewerFromHeaders,
  workspacesFromHeaders,
} from "~/platform/auth";

// Route guards call this. Null means signed out.
export const getViewer = createServerFn().handler(async () => {
  const headers = getRequestHeaders();
  const viewer = await viewerFromHeaders(headers);
  if (!viewer) return null;
  const [workspaces, color] = await Promise.all([
    workspacesFromHeaders(headers),
    colorFromHeaders(headers, viewer),
  ]);
  return { ...viewer, color, workspaces };
});
