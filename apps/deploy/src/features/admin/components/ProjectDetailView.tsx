import { useSuspenseQuery } from "@tanstack/react-query";
import { Can } from "~/features/admin/components/Can";
import { EditProjectForm } from "~/features/admin/components/EditProjectForm";
import { ReplaceTokenForm } from "~/features/admin/components/ReplaceTokenForm";
import { BackupBoxesSection } from "~/features/backup-boxes/components/BackupBoxesSection";
import { useTRPC } from "~/platform/trpc-client";
import { Badge } from "~/ui/Badge";
import { PageHeader } from "~/ui/PageHeader";

export function ProjectDetailView({ projectId }: { projectId: string }) {
  const trpc = useTRPC();
  const { data: project } = useSuspenseQuery(
    trpc.admin.projects.get.queryOptions({ projectId }),
  );

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={project.name}
        description={`${project.workspaceCount} of ${project.maxWorkspaces} workspaces placed.`}
        meta={project.id}
        actions={
          <>
            <Badge>{project.purpose}</Badge>
            {project.acceptsWorkspaces ? (
              <Badge tone="ion">Accepting</Badge>
            ) : (
              <Badge>Closed</Badge>
            )}
          </>
        }
      />
      <Can permission="projects.manage">
        <EditProjectForm
          key={project.updatedAt.toISOString()}
          project={project}
        />
        <ReplaceTokenForm projectId={project.id} />
      </Can>
      {project.purpose === "backups" ? (
        <BackupBoxesSection projectId={project.id} />
      ) : null}
    </div>
  );
}
