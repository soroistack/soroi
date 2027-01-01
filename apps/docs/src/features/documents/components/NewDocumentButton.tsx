import { Button } from "@soroi/ui";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { Plus } from "lucide-react";
import { toast } from "sonner";
import { putInList } from "~/features/documents/document-cache";
import { useTRPC } from "~/platform/trpc-client";

export function NewDocumentButton() {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const create = useMutation(
    trpc.documents.create.mutationOptions({
      onSuccess: (created) => {
        putInList(queryClient, trpc, created);
        void navigate({
          to: "/d/$documentId",
          params: { documentId: created.id },
        });
      },
      onError: (error) => toast.error(error.message),
    }),
  );
  return (
    <Button
      variant="primary"
      size="sm"
      loading={create.isPending}
      onClick={() => create.mutate({ id: crypto.randomUUID() })}
    >
      {create.isPending ? null : <Plus />}
      New document
    </Button>
  );
}
