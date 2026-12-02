import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { Trash2 } from "lucide-react";
import { toast } from "sonner";
import { useTRPC } from "~/platform/trpc-client";
import { Button } from "~/ui/Button";
import { Dialog } from "~/ui/Dialog";

export function DeleteBranchDialog({
  slug,
  branch,
  merged,
}: {
  slug: string;
  branch: string;
  merged: boolean;
}) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const remove = useMutation(
    trpc.branches.delete.mutationOptions({
      onSuccess: async () => {
        await Promise.all([
          queryClient.invalidateQueries({ queryKey: trpc.branches.pathKey() }),
          queryClient.invalidateQueries({ queryKey: trpc.projects.pathKey() }),
        ]);
        setOpen(false);
        toast.success(`Deleted ${branch}`);
        void navigate({
          to: "/p/$project/branches",
          params: { project: slug },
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
        <Button variant="ghost" size="sm" className="text-danger">
          <Trash2 />
          Delete
        </Button>
      }
      title={`Delete ${branch}?`}
      description={
        merged
          ? "Main keeps the merged texts. The branch's changes stay in the history."
          : "Its texts and new keys go away without reaching main. Its changes stay in the history."
      }
      size="sm"
    >
      <Button
        variant="danger"
        loading={remove.isPending}
        onClick={() => remove.mutate({ project: slug, branch })}
      >
        Delete branch
      </Button>
    </Dialog>
  );
}
