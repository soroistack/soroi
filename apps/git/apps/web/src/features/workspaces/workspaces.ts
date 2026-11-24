export interface Workspace {
  slug: string;
  name: string;
  role: "owner" | "member";
  personal?: boolean;
}

export const workspaceLabel = (w: Workspace) => (w.personal ? w.slug : w.name);
