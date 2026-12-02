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
  return (
    <main className="mx-auto flex w-full max-w-6xl flex-col gap-8 px-4 py-10 sm:px-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-title font-semibold tracking-tight">Projects</h1>
        <Link to="/new" className={buttonVariants({ variant: "primary" })}>
          <Plus />
          New project
        </Link>
      </div>
      {projects.length === 0 ? (
        <div className="border-line bg-surface flex flex-col items-start gap-3 rounded-2xl border p-6">
          <p className="text-fg font-medium">No projects yet.</p>
          <p className="text-fg-muted text-sm">
            Make one here, or ask an AI agent to start a design.
          </p>
        </div>
      ) : (
        <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {projects.map((project) => (
            <li key={project.id}>
              <ProjectCard project={project} />
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
