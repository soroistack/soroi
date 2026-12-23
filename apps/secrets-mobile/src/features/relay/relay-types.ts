// A copy of apps/secrets relay-types.ts: what the server sends a device that holds the vault keys.

export type RelayTool =
  | "find_items"
  | "save_item"
  | "trash_item"
  | "undo_changes";

export type RelayRequest = {
  requestId: string;
  tool: RelayTool;
  input: Record<string, unknown>;
  /** The agent that asked, e.g. "Claude Code". Shown when the person approves. */
  agent: string;
  /** Pushes for this request carry it, so history shows them as the agent's. */
  source: string;
  workspaceId: string;
};

/** What the phone does for one request. Trash and undo wait for the person. */
export type RelayPlan = {
  needsApproval: boolean;
  summary: string;
  run(): Promise<unknown>;
};
