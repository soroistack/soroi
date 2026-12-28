import { createFileRoute } from "@tanstack/react-router";
import {
  getProject,
  putProject,
} from "~/features/upload-api/server/upload-api";

export const Route = createFileRoute("/api/projects/$id")({
  server: {
    handlers: {
      GET: ({ request, params }) => getProject(request, params.id),
      PUT: ({ request, params }) => putProject(request, params.id),
    },
  },
});
