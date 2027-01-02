import { createFileRoute } from "@tanstack/react-router";
import {
  getProjects,
  postProject,
} from "~/features/upload-api/server/upload-api";

export const Route = createFileRoute("/api/projects/")({
  server: {
    handlers: {
      GET: ({ request }) => getProjects(request),
      POST: ({ request }) => postProject(request),
    },
  },
});
