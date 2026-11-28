export interface Viewer {
  id: string;
  email: string;
  name: string;
  /** The active Soroi workspace. Sites and API tokens belong to it. Null until the user makes one. */
  workspaceId: string | null;
  workspaceName: string | null;
}
