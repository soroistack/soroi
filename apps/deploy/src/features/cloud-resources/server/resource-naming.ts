// Labels on every Hetzner resource Dokkr creates. Ownership lives in cloud_resource.
// The labels serve debugging and let the mirror sync adopt resources after a lost write.
export const LABEL_WORKSPACE = "orbit.workspace";
export const LABEL_MANAGED = "orbit.managed";
export const LABEL_SYSTEM = "orbit.system";

// A short, stable tag per workspace, e.g. "w3f9a1c". Hetzner names are unique per project,
// and many workspaces share one project, so every tenant name starts with this tag.
export function workspaceTag(workspaceId: string) {
  return `w${workspaceId.replaceAll("-", "").slice(0, 6).toLowerCase()}`;
}

export function toHetznerName(workspaceId: string, name: string) {
  return `${workspaceTag(workspaceId)}-${name}`;
}

// The name the tenant sees. Names without this workspace's prefix stay as they are.
export function fromHetznerName(workspaceId: string, hetznerName: string) {
  const prefix = `${workspaceTag(workspaceId)}-`;
  return hetznerName.startsWith(prefix)
    ? hetznerName.slice(prefix.length)
    : hetznerName;
}

export function workspaceLabels(workspaceId: string): Record<string, string> {
  return { [LABEL_WORKSPACE]: workspaceId, [LABEL_MANAGED]: "true" };
}
