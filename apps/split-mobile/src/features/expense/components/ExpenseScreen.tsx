import { useLocalSearchParams } from "expo-router";
import { useGroup } from "~/features/api/queries";
import { ExpenseForm } from "~/features/expense/components/ExpenseForm";
import { ScreenState } from "~/features/ui/components/ScreenState";

/** Adds an expense, or edits one when `entryId` is given. */
export function ExpenseScreen() {
  const { groupId, entryId } = useLocalSearchParams<{
    groupId: string;
    entryId?: string;
  }>();
  const group = useGroup(groupId);
  if (!group.data)
    return (
      <ScreenState error={group.error} onRetry={() => void group.refetch()} />
    );
  const entry = entryId
    ? group.data.entries.find((row) => row.id === entryId)
    : undefined;
  if (entryId && !entry)
    return (
      <ScreenState
        error={new Error("This expense was deleted.")}
        onRetry={() => void group.refetch()}
      />
    );
  return <ExpenseForm group={group.data} entry={entry} />;
}
