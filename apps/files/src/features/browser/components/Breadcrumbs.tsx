import type { Crumb, ListMode } from "~/features/browser/types";
import { useState } from "react";
import { cn } from "@soroi/ui";
import { Link } from "@tanstack/react-router";
import { ChevronRight } from "lucide-react";
import { NODE_DRAG_TYPE } from "~/features/browser/types";
import { useNodeActions } from "~/features/browser/use-node-actions";

const crumbClasses =
  "rounded-chip hover:bg-raised hover:text-fg truncate px-1.5 py-0.5 transition-colors";

// The way up. In the app a row dropped on a folder of the way moves there.
export function Breadcrumbs({
  root,
  crumbs,
  mode,
  canDrop,
}: {
  // The first step: My files, Shared with me, or the shared folder of a link.
  root:
    | { label: string; to: "/" | "/shared" }
    | { label: string; folderId: string };
  crumbs: Crumb[];
  mode: ListMode;
  canDrop: boolean;
}) {
  const actions = useNodeActions();
  const [over, setOver] = useState<string | null>(null);
  const dropProps = (target: string | null, key: string) =>
    canDrop && mode.kind === "member"
      ? {
          onDragOver: (event: React.DragEvent) => {
            if (!event.dataTransfer.types.includes(NODE_DRAG_TYPE)) return;
            event.preventDefault();
            setOver(key);
          },
          onDragLeave: () => setOver(null),
          onDrop: (event: React.DragEvent) => {
            const moved = event.dataTransfer.getData(NODE_DRAG_TYPE);
            event.preventDefault();
            setOver(null);
            if (moved && moved !== target)
              actions.move.mutate({ ids: [moved], parentId: target });
          },
        }
      : {};
  const folderLink = (id: string, label: string) =>
    mode.kind === "link" ? (
      <Link
        to="/s/$token"
        params={{ token: mode.token }}
        search={{ folder: id }}
        className={cn(crumbClasses, over === id && "bg-accent/15")}
        {...dropProps(id, id)}
      >
        {label}
      </Link>
    ) : (
      <Link
        to="/folder/$folderId"
        params={{ folderId: id }}
        className={cn(crumbClasses, over === id && "bg-accent/15")}
        {...dropProps(id, id)}
      >
        {label}
      </Link>
    );
  return (
    <nav
      aria-label="Folders"
      className="text-fg-muted flex min-w-0 flex-wrap items-center gap-0.5 text-sm"
    >
      {"to" in root ? (
        <Link
          to={root.to}
          className={cn(crumbClasses, over === "root" && "bg-accent/15")}
          {...(root.to === "/" ? dropProps(null, "root") : {})}
        >
          {root.label}
        </Link>
      ) : (
        folderLink(root.folderId, root.label)
      )}
      {crumbs.map((crumb) => (
        <span key={crumb.id} className="flex min-w-0 items-center gap-0.5">
          <ChevronRight className="text-fg-subtle size-3.5 shrink-0" />
          {folderLink(crumb.id, crumb.name)}
        </span>
      ))}
    </nav>
  );
}
