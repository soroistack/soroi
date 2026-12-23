import { ConfirmButton } from "@soroi/ui";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { Trash2 } from "lucide-react";
import { toast } from "sonner";
import { dropFromList } from "~/features/documents/document-cache";
import { useTRPC } from "~/platform/trpc-client";

export function DeleteDocumentButton({ documentId }: { documentId: string }) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const remove = useMutation(
    trpc.documents.remove.mutationOptions({
      onSuccess: () => {
        dropFromList(queryClient, trpc, documentId);
        void navigate({ to: "/" });
        toast.success("Document deleted");
      },
      onError: (error) => toast.error(error.message),
    }),
  );
  return (
    <ConfirmButton
      variant="ghost"
      size="sm"
      loading={remove.isPending}
      onConfirm={() => remove.mutate({ documentId })}
      confirmLabel="Delete for good?"
    >
      <Trash2 />
      <span className="hidden lg:inline">Delete</span>
    </ConfirmButton>
  );
}
