import type { SuiteAppId } from "@soroi/suite";

export type FlowCall = { app: SuiteAppId; tool: string };

export const flowPrompt =
  "I want a booking page for my bike shop, and ads for the spring sale.";

export const flowReply = "On it. Planning, building and shipping.";

export const flowDone =
  "Done. book.ratas.bike is live, the first error is fixed, and 3 ad sizes wait in Posts.";

// Columns of the tile grid on wide screens. Each row of tiles gets one line from the hub.
export const FLOW_COLUMNS = 3;

export const flowCalls: FlowCall[] = [
  { app: "time", tool: "start_timer" },
  { app: "notes", tool: "create_page" },
  { app: "design", tool: "push_board" },
  { app: "issues", tool: "create_issue" },
  { app: "git", tool: "create_merge_request" },
  { app: "secrets", tool: "save_secret" },
  { app: "translate", tool: "upsert_translations" },
  { app: "deploy", tool: "create_app" },
  { app: "send", tool: "add_domain" },
  { app: "posts", tool: "create_post" },
  { app: "analytics", tool: "get_app_stats" },
  { app: "monitor", tool: "set_issue_status" },
];
