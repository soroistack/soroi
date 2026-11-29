import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { Trash2 } from "lucide-react";
import { toast } from "sonner";
import { dropFromList } from "~/features/pages/page-cache";
import { useTRPC } from "~/platform/trpc-client";
import { ConfirmButton } from "~/ui/ConfirmButton";

export function DeletePageButton({ pageId }: { pageId: string }) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const remove = useMutation(
    trpc.pages.remove.mutationOptions({
      onSuccess: () => {
        dropFromList(queryClient, trpc, pageId);
        void navigate({ to: "/" });
        toast.success("Page deleted");
      },
      onError: (error) => toast.error(error.message),
    }),
  );
  return (
    <ConfirmButton
      variant="ghost"
      size="sm"
      loading={remove.isPending}
      onConfirm={() => remove.mutate({ pageId })}
      confirmLabel="Delete for good?"
    >
      <Trash2 />
      Delete
    </ConfirmButton>
  );
}
