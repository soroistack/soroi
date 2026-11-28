import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { Plus } from "lucide-react";
import { useTRPC } from "~/platform/trpc-client";
import { Button } from "~/ui/Button";
import { cn } from "~/ui/class-names";
import { inputClasses } from "~/ui/input-classes";

export function NewProjectForm() {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const create = useMutation(
    trpc.projects.create.mutationOptions({
      onSuccess: async ({ id }) => {
        await queryClient.invalidateQueries();
        await navigate({ to: "/p/$projectId", params: { projectId: id } });
      },
    }),
  );
  return (
    <form
      className="flex flex-wrap items-start gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        create.mutate({
          name: String(new FormData(event.currentTarget).get("name")),
        });
      }}
    >
      <input
        name="name"
        required
        maxLength={60}
        placeholder="New project, e.g. Shop backend"
        aria-label="Project name"
        className={cn(inputClasses, "h-10 max-w-sm flex-1")}
      />
      <Button type="submit" loading={create.isPending}>
        <Plus />
        Create project
      </Button>
      {create.error ? (
        <p className="text-danger w-full text-sm">{create.error.message}</p>
      ) : null}
    </form>
  );
}
