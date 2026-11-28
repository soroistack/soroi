import { createFileRoute } from "@tanstack/react-router";
import { markdownPage, textResponse } from "~/lib/llms";

export const Route = createFileRoute("/docs_/{$slug}.md")({
  server: {
    handlers: {
      GET: ({ params }) => {
        const markdown = markdownPage(params.slug);
        return markdown ? textResponse(markdown, "text/markdown") : textResponse("Not found\n", "text/plain", 404);
      },
    },
  },
});
