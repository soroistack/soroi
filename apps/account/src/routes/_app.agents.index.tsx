import { createFileRoute } from "@tanstack/react-router";
import { AgentsPage } from "~/features/mcp/components/AgentsPage";
import { getAgentsPage } from "~/features/mcp/functions";

export const Route = createFileRoute("/_app/agents/")({
  loader: () => getAgentsPage(),
  head: () => ({ meta: [{ title: "MCP · Soroi Account" }] }),
  component: AgentsPage,
});
