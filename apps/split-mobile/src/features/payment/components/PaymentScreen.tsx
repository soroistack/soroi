import { useLocalSearchParams } from "expo-router";
import { useGroup } from "~/features/api/queries";
import { PaymentForm } from "~/features/payment/components/PaymentForm";
import { ScreenState } from "~/features/ui/components/ScreenState";

/** Records a payment. `from`, `to` and `amount` come from a settle-up suggestion; `entryId` edits one. */
export function PaymentScreen() {
  const params = useLocalSearchParams<{
    groupId: string;
    entryId?: string;
    from?: string;
    to?: string;
    amount?: string;
  }>();
  const group = useGroup(params.groupId);
  if (!group.data)
    return (
      <ScreenState error={group.error} onRetry={() => void group.refetch()} />
    );
  const entry = params.entryId
    ? group.data.entries.find((row) => row.id === params.entryId)
    : undefined;
  if (params.entryId && !entry)
    return (
      <ScreenState
        error={new Error("This payment was deleted.")}
        onRetry={() => void group.refetch()}
      />
    );
  const amount = Number(params.amount);
  const preset =
    params.from && params.to && Number.isInteger(amount)
      ? { from: params.from, to: params.to, amount }
      : undefined;
  return <PaymentForm group={group.data} entry={entry} preset={preset} />;
}
