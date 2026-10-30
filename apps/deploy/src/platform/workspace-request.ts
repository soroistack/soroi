// How a request names its workspace. Shared by the tRPC server and the browser client.
export const WORKSPACE_HEADER = "x-orbit-workspace";
// EventSource cannot send headers. Subscriptions send the workspace in tRPC connectionParams.
export const WORKSPACE_CONNECTION_PARAM = "workspaceId";
