import type { WorkspaceStatus } from "~/features/workspaces/workspaces";
import { Badge } from "~/ui/Badge";

export function WorkspaceStatusBadge({ status }: { status: WorkspaceStatus }) {
  return status === "suspended" ? (
    <Badge tone="danger">Suspended</Badge>
  ) : (
    <Badge tone="ion">Active</Badge>
  );
}
