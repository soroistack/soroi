// The person behind a call, from a session or Account's MCP relay token.
// Every member of a workspace reads and changes its monitors, incidents and pages.
export type Actor = {
  userId: string;
  workspaceId: string;
};
