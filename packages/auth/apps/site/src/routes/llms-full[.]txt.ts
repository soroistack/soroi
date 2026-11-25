import { createFileRoute } from "@tanstack/react-router";
import { llmsFullTxt, textResponse } from "~/lib/llms";

export const Route = createFileRoute("/llms-full.txt")({
  server: { handlers: { GET: () => textResponse(llmsFullTxt(), "text/plain") } },
});
