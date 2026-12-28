import { buttonVariants, PageHeader } from "@soroi/ui";
import { useSuspenseQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Plus } from "lucide-react";
import { AddWays } from "~/features/projects/components/AddWays";
import { ProjectRow } from "~/features/projects/components/ProjectRow";
import { useTRPC } from "~/platform/trpc-client";

export function ProjectsPage() {
  const trpc = useTRPC();
  const { data: projects } = useSuspenseQuery(
    trpc.projects.list.queryOptions(),
  );
  const empty = projects.length === 0;
  return (
    <main className="mx-auto flex w-full max-w-4xl flex-col gap-8 px-4 py-8 sm:px-6 sm:py-12">
      <PageHeader
        title="APIs"
        description={
          empty
            ? "Add the first API of this workspace. Everybody in it can then read the docs here."
            : undefined
        }
        actions={
          empty ? null : (
            <Link to="/new" className={buttonVariants({ variant: "primary" })}>
              <Plus />
              Add an API
            </Link>
          )
        }
      />
      {empty ? (
        <AddWays />
      ) : (
        <ul className="-mx-4 flex flex-col">
          {projects.map((project) => (
            <ProjectRow key={project.id} project={project} />
          ))}
        </ul>
      )}
    </main>
  );
}
