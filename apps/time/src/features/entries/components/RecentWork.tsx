import { Play } from "lucide-react";
import { ProjectDot } from "~/features/projects/components/ProjectDot";
import { useProjects } from "~/features/projects/components/use-projects";

type Work = { description: string; projectId: string | null };

// One click starts the timer again on something done lately.
export function RecentWork({
  items,
  disabled,
  onPick,
}: {
  items: Work[];
  disabled: boolean;
  onPick: (item: Work) => void;
}) {
  const { projectOf } = useProjects();
  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="text-fg-subtle text-caption mr-1">Again</span>
      {items.map((item) => {
        const project = projectOf(item.projectId);
        return (
          <button
            key={`${item.description}|${item.projectId}`}
            type="button"
            disabled={disabled}
            onClick={() => onPick(item)}
            className="rounded-chip border-line bg-surface/60 hover:border-accent/50 hover:text-fg text-fg-muted group flex max-w-64 cursor-pointer items-center gap-2 border px-2.5 py-1 text-sm transition-colors disabled:opacity-50"
          >
            <ProjectDot color={project?.color} />
            <span className="truncate">
              {item.description || project?.name || "No description"}
            </span>
            <Play className="text-fg-subtle group-hover:text-accent size-3 shrink-0 fill-current" />
          </button>
        );
      })}
    </div>
  );
}
