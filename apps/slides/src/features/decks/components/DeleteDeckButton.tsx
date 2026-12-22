import { ConfirmButton } from "@soroi/ui";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { Trash2 } from "lucide-react";
import { toast } from "sonner";
import { dropFromList } from "~/features/decks/deck-cache";
import { useTRPC } from "~/platform/trpc-client";

export function DeleteDeckButton({ deckId }: { deckId: string }) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const remove = useMutation(
    trpc.decks.remove.mutationOptions({
      onSuccess: () => {
        dropFromList(queryClient, trpc, deckId);
        void navigate({ to: "/" });
        toast.success("Deck deleted");
      },
      onError: (error) => toast.error(error.message),
    }),
  );
  return (
    <ConfirmButton
      variant="ghost"
      size="sm"
      loading={remove.isPending}
      onConfirm={() => remove.mutate({ deckId })}
      confirmLabel="Delete for good?"
    >
      <Trash2 />
      <span className="hidden xl:inline">Delete</span>
    </ConfirmButton>
  );
}
