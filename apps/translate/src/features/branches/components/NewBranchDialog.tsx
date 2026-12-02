import { useState } from "react";
import {
  useMutation,
  useQueryClient,
  useSuspenseQuery,
} from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { GitBranch } from "lucide-react";
import { toast } from "sonner";
import { MAIN_BRANCH } from "~/features/branches/branches";
import { RefSelect } from "~/features/branches/components/RefSelect";
import { useTRPC } from "~/platform/trpc-client";
import { Button } from "~/ui/Button";
import { Dialog } from "~/ui/Dialog";
import { Field } from "~/ui/Field";
import { Input } from "~/ui/Input";

export function NewBranchDialog({ slug }: { slug: string }) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [from, setFrom] = useState<string>(MAIN_BRANCH);
  const { data: branches } = useSuspenseQuery(
    trpc.branches.list.queryOptions({ project: slug }),
  );
  const openBranches = branches
    .filter((row) => !row.mergedAt)
    .map((row) => row.name);
  const create = useMutation(
    trpc.branches.create.mutationOptions({
      onSuccess: async (created) => {
        await Promise.all([
          queryClient.invalidateQueries({ queryKey: trpc.branches.pathKey() }),
          queryClient.invalidateQueries({ queryKey: trpc.projects.pathKey() }),
        ]);
        setOpen(false);
        toast.success(`Created ${created.name}. Edits now go to it.`);
        void navigate({
          to: "/p/$project",
          params: { project: slug },
          search: { branch: created.name },
        });
      },
      onError: (error) => toast.error(error.message),
    }),
  );

  return (
    <Dialog
      open={open}
      onOpenChange={setOpen}
      trigger={
        <Button variant="branch" size="sm">
          <GitBranch />
          New branch
        </Button>
      }
      title="New branch"
      description="It starts with the texts of the branch you pick. What you change on it stays there until you merge it."
      size="sm"
    >
      <form
        className="flex flex-col gap-4"
        action={(form) =>
          create.mutate({
            project: slug,
            name: String(form.get("name") ?? "").trim(),
            from,
          })
        }
      >
        <Field
          label="Name"
          htmlFor="branch-name"
          hint="Use the name of the feature's git branch, so it is easy to find."
        >
          <Input
            id="branch-name"
            name="name"
            mono
            required
            placeholder="checkout-redesign"
          />
        </Field>
        <Field
          label="From"
          htmlFor="branch-from"
          hint="Like git: a branch from another branch starts with its changes."
        >
          <RefSelect
            id="branch-from"
            label="From"
            value={from}
            branches={openBranches}
            onChange={setFrom}
          />
        </Field>
        <Button type="submit" variant="branch" loading={create.isPending}>
          Create branch
        </Button>
      </form>
    </Dialog>
  );
}
