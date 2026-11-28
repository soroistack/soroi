import { Link } from "@tanstack/react-router";
import { KeyRound, Users } from "lucide-react";
import { Badge } from "~/ui/Badge";

export function ProjectCard({
  project,
}: {
  project: {
    id: string;
    name: string;
    secrets: number;
    people: number;
    hasAccess: boolean;
    canEdit: boolean | null;
  };
}) {
  return (
    <Link
      to={project.hasAccess ? "/p/$projectId" : "/p/$projectId/access"}
      params={{ projectId: project.id }}

      className="rounded-panel border-line bg-surface hover:border-accent/50 shadow-highlight flex h-full flex-col gap-4 border p-5 transition-colors"
    >
      <div className="flex items-start justify-between gap-3">
        <h2 className="font-display text-base font-medium tracking-tight">
          {project.name}
        </h2>
        {!project.hasAccess ? (
          <Badge>No access</Badge>
        ) : project.canEdit ? (
          <Badge tone="accent">Can edit</Badge>
        ) : (
          <Badge>Read only</Badge>
        )}
      </div>
      <div className="text-fg-muted text-caption mt-auto flex gap-4">
        <span className="flex items-center gap-1.5">
          <KeyRound className="size-3.5" />
          {project.secrets} {project.secrets === 1 ? "secret" : "secrets"}
        </span>
        <span className="flex items-center gap-1.5">
          <Users className="size-3.5" />
          {project.people} {project.people === 1 ? "person" : "people"}
        </span>
      </div>
    </Link>
  );
}
