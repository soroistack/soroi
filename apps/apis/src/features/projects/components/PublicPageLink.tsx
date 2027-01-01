import type { projectOutline } from "~/features/projects/server/service";
import { Link } from "@tanstack/react-router";

export function PublicPageLink({
  project,
}: {
  project: Awaited<ReturnType<typeof projectOutline>>;
}) {
  return (
    <li>
      <Link
        to="/p/$projectId/public"
        params={{ projectId: project.id }}
        className="rounded-control text-fg-muted hover:text-fg data-[status=active]:bg-raised data-[status=active]:text-fg flex min-h-11 items-center justify-between gap-3 px-3 text-sm transition-colors duration-150 lg:min-h-8 lg:py-1"
      >
        Public page
        <span className="text-caption text-fg-subtle">
          {!project.published
            ? "Off"
            : project.newKeys > 0
              ? `${project.newKeys} new`
              : "On"}
        </span>
      </Link>
    </li>
  );
}
