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

// The browser asks for this once per visit. The server render puts it in the query cache, so a
// click to another page waits for no request. Signing in and switching workspaces reload the page.
export const viewerQuery = {
  queryKey: ["viewer"],
  queryFn: () => getViewer(),
  staleTime: Infinity,
  gcTime: Infinity,
};
