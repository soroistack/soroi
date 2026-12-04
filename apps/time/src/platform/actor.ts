// The person behind a call, from a session, an API token or Account's MCP relay token.
export type Actor = {
  userId: string;
  workspaceId: string;
  isAdmin: boolean;
  // Days, weeks and the dates of a period are counted in this zone.
  timeZone: string;
};
