import type { z } from "zod/v4";
import type { McpActor } from "~/features/mcp/server/grant-actor";
import type { WorkspaceRow } from "~/features/operations/server/define-operation";
import type { OperationsDeps } from "~/features/operations/server/service";
import type { DbOrTx } from "~/platform/db";

// read: listed for every token. write: listed only for read-write tokens.
export type McpToolAccess = "read" | "write";

export interface McpToolContext {
  db: DbOrTx;
  workspace: WorkspaceRow;
  actor: McpActor;
  // Dokkr's public URL, for links the agent shows to the user.
  baseUrl: string;
  operations: OperationsDeps;
}

export interface McpToolOutput {
  // Short human summary. The server appends `data` as JSON.
  text: string;
  data?: unknown;
  isError?: boolean;
}

// Method syntax keeps the input parameter bivariant, so typed tools fit in one list.
export interface McpTool<TInput = unknown> {
  // snake_case, unique across all tools.
  name: string;
  title: string;
  description: string;
  access: McpToolAccess;
  // Must be an object schema. MCP clients get it as JSON Schema.
  input: z.ZodType<TInput>;
  run(ctx: McpToolContext, input: TInput): Promise<McpToolOutput>;
}

export function defineMcpTool<TInput>(tool: McpTool<TInput>) {
  return tool;
}
