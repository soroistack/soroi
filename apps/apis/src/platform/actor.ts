// The person behind a call, from a session, a desktop token or Account's MCP relay token.
export type Actor = {
  userId: string;
  workspaceId: string;
  isAdmin: boolean;
};
