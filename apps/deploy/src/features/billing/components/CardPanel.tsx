import {
  useMutation,
  useQueryClient,
  useSuspenseQuery,
} from "@tanstack/react-query";
import { CreditCard } from "lucide-react";
import { toast } from "sonner";
import { AddCardDialog } from "~/features/billing/components/AddCardDialog";
import { useTRPC } from "~/platform/trpc-client";
import { Badge } from "~/ui/Badge";
import { Button } from "~/ui/Button";
import { Card } from "~/ui/Card";

export function CardPanel() {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const { data } = useSuspenseQuery(trpc.billing.overview.queryOptions());
  const testCard = useMutation(trpc.billing.addTestCard.mutationOptions());
  const { card } = data;

  async function addTestCard() {
    try {
      await testCard.mutateAsync();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Try again.");
      return;
    }
    await queryClient.invalidateQueries({
      queryKey: trpc.billing.overview.queryKey(),
    });
    toast.success("Test card added.");
  }

  return (
    <Card
      title="Card"
      description="Orbit charges this card once a month for the month before, and once for each domain payment."
      actions={
        card.status === "active" ? (
          <Badge tone="ion">Active</Badge>
        ) : card.status === "failed" ? (
          <Badge tone="danger">Declined</Badge>
        ) : (
          <Badge>No card</Badge>
        )
      }
    >
      <div className="flex items-center gap-3">
        <div className="bg-raised rounded-control grid size-10 shrink-0 place-items-center">
          <CreditCard className="text-fg-muted size-5" aria-hidden />
        </div>
        {card.last4 ? (
          <p className="text-sm">
            <span className="capitalize">{card.brand}</span> ending in{" "}
            <span className="font-mono tabular-nums">{card.last4}</span>
          </p>
        ) : (
          <p className="text-fg-muted text-sm">
            Add a card before you create paid resources.
          </p>
        )}
      </div>
      {!data.canManage ? (
        <p className="text-fg-subtle text-[0.8125rem]">
          Only owners and admins can change the card.
        </p>
      ) : data.cardMode === "stripe" ? (
        <AddCardDialog replace={card.status !== "none"} />
      ) : data.cardMode === "test" ? (
        <Button
          className="self-start"
          loading={testCard.isPending}
          onClick={() => void addTestCard()}
        >
          Use a test card (dev only)
        </Button>
      ) : (
        <p className="text-fg-subtle text-[0.8125rem]">
          Card payments are not set up on this server yet.
        </p>
      )}
    </Card>
  );
}
