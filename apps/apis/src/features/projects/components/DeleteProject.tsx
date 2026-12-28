import { useState } from "react";
import { Button, ConfirmDialog } from "@soroi/ui";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";
import { useTRPC } from "~/platform/trpc-client";

export function DeleteProject({
  project,
}: {
  project: { id: string; published: boolean; outline: { name: string } };
}) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [asking, setAsking] = useState(false);
  const remove = useMutation(
    trpc.projects.delete.mutationOptions({
      onSuccess: async () => {
        await navigate({ to: "/" });
        await queryClient.invalidateQueries(trpc.projects.list.pathFilter());
      },
      onError: (error) => toast.error(error.message),
    }),
  );
  return (
    <>
      <Button
        size="sm"
        variant="ghost"
        loading={remove.isPending}
        onClick={() => setAsking(true)}
      >
        Delete this API
      </Button>
      {asking ? (
        <ConfirmDialog
          title={`Delete ${project.outline.name}?`}
          confirmLabel="Delete"
          onConfirm={() => remove.mutate({ id: project.id })}
          onClose={() => setAsking(false)}
        >
          The docs go away for the whole workspace
          {project.published ? ", and the public page stops working" : ""}. This
          cannot be undone.
        </ConfirmDialog>
      ) : null}
    </>
  );
}
