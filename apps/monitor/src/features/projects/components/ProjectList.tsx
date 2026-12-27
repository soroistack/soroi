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
    <main className="mx-auto flex w-full max-w-5xl flex-col gap-6 px-4 py-8 sm:px-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="font-display text-title font-medium tracking-tight">
            Projects
          </h1>
          <p className="text-fg-muted">One project per app.</p>
        </div>
        <Link to="/new" className={buttonVariants({ variant: "primary" })}>
          <Plus />
          New project
        </Link>
      </div>
      <ul className="grid gap-3 md:grid-cols-2">
        {projects.map((project) => (
          <li key={project.id}>
            <ProjectCard project={project} />
          </li>
        ))}
      </ul>
    </main>
  );
}
