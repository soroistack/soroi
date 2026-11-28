import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useTRPC } from "~/platform/trpc-client";
import { Button } from "~/ui/Button";
import { cn } from "~/ui/class-names";
import { inputClasses } from "~/ui/input-classes";

export function InviteForm() {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const invite = useMutation(
    trpc.people.invite.mutationOptions({
      onSuccess: async (_, input) => {
        toast.success(`Invite sent to ${input.email}`);
        await queryClient.invalidateQueries();
      },
    }),
  );
  return (
    <form
      className="flex flex-wrap items-start gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        invite.mutate({
          email: String(form.get("email")),
          role: form.get("role") === "admin" ? "admin" : "member",
        });
        event.currentTarget.reset();
      }}
    >
      <input
        name="email"
        type="email"
        required
        placeholder="teammate@company.com"
        aria-label="E-mail"
        className={cn(inputClasses, "h-10 max-w-sm flex-1")}
      />
      <select
        name="role"
        aria-label="Role"
        defaultValue="member"
        className={cn(inputClasses, "h-10 w-32")}
      >
        <option value="member">Member</option>
        <option value="admin">Admin</option>
      </select>
      <Button type="submit" loading={invite.isPending}>
        Invite
      </Button>
      {invite.error ? (
        <p className="text-danger w-full text-sm">{invite.error.message}</p>
      ) : null}
    </form>
  );
}
