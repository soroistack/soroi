import {
  useMutation,
  useQueryClient,
  useSuspenseQuery,
} from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { toast } from "sonner";
import { AdminWorkspaceBilling } from "~/features/admin/components/AdminWorkspaceBilling";
import { Can } from "~/features/admin/components/Can";
import { PowerOffServersButton } from "~/features/admin/components/PowerOffServersButton";
import { WorkspaceStatusBadge } from "~/features/admin/components/WorkspaceStatusBadge";
import { useTRPC } from "~/platform/trpc-client";
import { Button } from "~/ui/Button";
import { buttonVariants } from "~/ui/button-variants";
import { Card } from "~/ui/Card";
import { ConfirmDialog } from "~/ui/ConfirmDialog";
import { PageHeader } from "~/ui/PageHeader";

export function AdminWorkspaceDetail({ workspaceId }: { workspaceId: string }) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const { data: workspace } = useSuspenseQuery(
    trpc.admin.workspaces.get.queryOptions({ workspaceId }),
  );
  const suspend = useMutation(trpc.admin.workspaces.suspend.mutationOptions());
  const reactivate = useMutation(
    trpc.admin.workspaces.reactivate.mutationOptions(),
  );
  const suspended = workspace.status === "suspended";

  async function changeStatus() {
    try {
      await (suspended ? reactivate : suspend).mutateAsync({ workspaceId });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Try again.");
      throw error;
    }
    await queryClient.invalidateQueries({ queryKey: trpc.admin.pathKey() });
    toast.success(
      suspended ? "Workspace reactivated." : "Workspace suspended.",
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={workspace.name}
        meta={workspace.id}
        description={
          workspace.project
            ? `Placed in ${workspace.project.name}.`
            : "Not placed in a project yet."
        }
        actions={
          <>
            <WorkspaceStatusBadge status={workspace.status} />
            <Link
              to="/admin/activity"
              search={{ workspaceId: workspace.id }}
              className={buttonVariants({ variant: "secondary" })}
            >
              Activity
            </Link>
            <Can permission="workspaces.suspend">
              <ConfirmDialog
                trigger={
                  <Button variant={suspended ? "primary" : "danger"}>
                    {suspended ? "Reactivate workspace" : "Suspend workspace"}
                  </Button>
                }
                title={
                  suspended
                    ? `Reactivate ${workspace.name}?`
                    : `Suspend ${workspace.name}?`
                }
                description={
                  suspended
                    ? "Members can change resources again."
                    : "Members can still sign in and read data, but every change is blocked. Running servers keep running."
                }
                confirmLabel={
                  suspended ? "Reactivate workspace" : "Suspend workspace"
                }
                tone={suspended ? "primary" : "danger"}
                onConfirm={changeStatus}
              />
              <PowerOffServersButton
                workspaceId={workspace.id}
                workspaceName={workspace.name}
              />
            </Can>
          </>
        }
      />
      <Card title="Members">
        <ul className="divide-line flex flex-col divide-y">
          {workspace.members.map((member) => (
            <li
              key={member.userId}
              className="flex items-center justify-between gap-3 py-2.5 text-sm"
            >
              <span className="truncate">{member.email ?? member.userId}</span>
              <span className="text-fg-muted">{member.role}</span>
            </li>
          ))}
        </ul>
      </Card>
      <AdminWorkspaceBilling workspaceId={workspace.id} />
    </div>
  );
}
