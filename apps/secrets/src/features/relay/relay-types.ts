// What the server sends a device that holds the vault keys. See SPEC.md "Relay".
export type RelayTool =
  | "find_items"
  | "save_item"
  | "trash_item"
  | "undo_changes";

export interface RelayRequest {
  requestId: string;
  tool: RelayTool;
  input: Record<string, unknown>;
  // The agent that asked, e.g. "Claude Code". Shown when the person approves.
  agent: string;
  // Pushes made for this request carry it, so history shows them as the agent's.
  source: string;
  workspaceId: string;
}
