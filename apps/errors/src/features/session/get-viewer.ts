import { createServerFn } from "@tanstack/react-start";
import { getRequestHeaders } from "@tanstack/react-start/server";
import { viewerFromHeaders } from "~/platform/auth";

// Route guards call this. Null means signed out.
export const getViewer = createServerFn().handler(() =>
  viewerFromHeaders(getRequestHeaders()),
);
