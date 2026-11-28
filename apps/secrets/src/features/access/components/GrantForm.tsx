import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useTRPC } from "~/platform/trpc-client";
import { Button } from "~/ui/Button";
import { cn } from "~/ui/class-names";
import { inputClasses } from "~/ui/input-classes";
import { personName } from "~/ui/person-name";

export function GrantForm({
  projectId,
  candidates,
}: {
  projectId: string;
  candidates: { id: string; name: string | null; email: string }[];
}) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const grant = useMutation(
    trpc.access.grant.mutationOptions({
      onSuccess: async () => {
        await queryClient.invalidateQueries();
      },
    }),
  );
  if (candidates.length === 0) {
    return (
      <p className="text-fg-muted text-sm">
        Everyone in the workspace has access. Invite more people on the People
        page.
      </p>
    );
  }
  return (
    <form
      className="flex flex-wrap items-start gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        grant.mutate({
          projectId,
          userId: String(form.get("userId")),
          canEdit: form.get("level") === "edit",
        });
      }}
    >
      <select
        name="userId"
        required
        aria-label="Person"
        className={cn(inputClasses, "h-10 max-w-xs flex-1")}
      >
        {candidates.map((person) => (
          <option key={person.id} value={person.id}>
            {personName(person)}
            {person.name ? ` (${person.email})` : ""}
          </option>
        ))}
      </select>
      <select
        name="level"
        aria-label="Access"
        defaultValue="read"
        className={cn(inputClasses, "h-10 w-32")}
      >
        <option value="read">Can read</option>
        <option value="edit">Can edit</option>
      </select>
      <Button type="submit" variant="primary" loading={grant.isPending}>
        Give access
      </Button>
      {grant.error ? (
        <p className="text-danger w-full text-sm">{grant.error.message}</p>
      ) : null}
    </form>
  );
}
