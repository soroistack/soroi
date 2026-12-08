import { Button } from "@soroi/ui";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { Plus } from "lucide-react";
import { toast } from "sonner";
import { putInList } from "~/features/decks/deck-cache";
import { useTRPC } from "~/platform/trpc-client";

export function NewDeckButton() {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const create = useMutation(
    trpc.decks.create.mutationOptions({
      onSuccess: (created) => {
        putInList(queryClient, trpc, created);
        void navigate({ to: "/d/$deckId", params: { deckId: created.id } });
      },
      onError: (error) => toast.error(error.message),
    }),
  );
  return (
    <Button
      variant="primary"
      size="sm"
      loading={create.isPending}
      onClick={() => create.mutate({})}
    >
      {create.isPending ? null : <Plus />}
      New deck
    </Button>
  );
}
