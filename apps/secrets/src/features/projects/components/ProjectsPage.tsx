import { useState } from "react";
import { ListFilter, matchesText, PageHeader } from "@soroi/ui";
import { useSuspenseQuery } from "@tanstack/react-query";
import { FolderLock } from "lucide-react";
import { NewProjectForm } from "~/features/projects/components/NewProjectForm";
import { ProjectCard } from "~/features/projects/components/ProjectCard";
import { useTRPC } from "~/platform/trpc-client";

export function ProjectsPage() {
  const trpc = useTRPC();
  const { data } = useSuspenseQuery(trpc.projects.list.queryOptions());
  const [query, setQuery] = useState("");
  const shown = data.projects.filter((project) =>
    matchesText(query, project.name),
  );
  return (
    <main className="mx-auto flex w-full max-w-5xl flex-col gap-8 px-4 py-8 sm:px-8">
      <PageHeader
        title="Projects"
        description={
          data.isAdmin
            ? "Every project in the workspace. You manage who has access, but you only read the secrets of projects you have access to."
            : "The projects you have access to. Ask an admin for access to others."
        }
        actions={
          data.projects.length > 0 ? (
            <ListFilter
              value={query}
              onChange={setQuery}
              placeholder="Filter projects"
            />
          ) : undefined
        }
      />
      <NewProjectForm />
      {data.projects.length === 0 ? (
        <div className="rounded-panel border-line text-fg-muted flex flex-col items-center gap-3 border border-dashed px-6 py-16 text-center">
          <FolderLock className="text-fg-subtle size-8" />
          <p>
            No projects yet. Make one for each app or client, then add its
            secrets.
          </p>
        </div>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {shown.length === 0 ? (
            <li className="text-fg-subtle text-sm">
              No project matches the filter.
            </li>
          ) : null}
          {shown.map((project) => (
            <li key={project.id}>
              <ProjectCard project={project} />
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
