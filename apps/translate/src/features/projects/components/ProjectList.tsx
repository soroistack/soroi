import { useState } from "react";
import { ListFilter, matchesText } from "@soroi/ui";
import { useSuspenseQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Plus } from "lucide-react";
import { ProjectCard } from "~/features/projects/components/ProjectCard";
import { useTRPC } from "~/platform/trpc-client";
import { buttonVariants } from "~/ui/button-variants";

export function ProjectList() {
  const trpc = useTRPC();
  const { data: projects } = useSuspenseQuery(
    trpc.projects.list.queryOptions(),
  );
  const [query, setQuery] = useState("");
  const shown = projects.filter((project) =>
    matchesText(query, project.name, project.slug),
  );
  return (
    <main className="mx-auto flex w-full max-w-5xl flex-col gap-6 px-4 py-8 sm:px-8">
      <div className="flex items-end justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="font-display text-title font-medium tracking-tight">
            Projects
          </h1>
          <p className="text-fg-muted">
            One project per app. Its texts sync to the app's language files.
          </p>
        </div>
        <div className="flex items-center gap-2">
          {projects.length > 0 ? (
            <ListFilter
              value={query}
              onChange={setQuery}
              placeholder="Filter projects"
            />
          ) : null}
          <Link to="/new" className={buttonVariants({ variant: "primary" })}>
            <Plus />
            New project
          </Link>
        </div>
      </div>
      {projects.length === 0 ? (
        <div className="rounded-panel border-line-strong flex flex-col items-start gap-3 border border-dashed p-8">
          <p className="font-medium">No projects yet</p>
          <p className="text-fg-muted max-w-prose text-sm">
            Make one for your app, add its languages, then connect the repo with
            the translate CLI.
          </p>
        </div>
      ) : (
        <ul className="grid gap-3 md:grid-cols-2">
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
