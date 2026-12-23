import type { Selection } from "~/features/media/use-selection";
import { Button, ConfirmButton } from "@soroi/ui";
import { LockOpen, Trash2 } from "lucide-react";
import { usePrivateActions } from "~/features/private/use-private-actions";

export function PrivateActions({ selection }: { selection: Selection }) {
  const actions = usePrivateActions();
  const ids = [...selection.ids];
  return (
    <>
      <Button
        size="sm"
        variant="ghost"
        disabled={actions.busy}
        onClick={() => void actions.moveOut(ids).then(selection.clear)}
      >
        <LockOpen />
        <span className="hidden sm:inline">Move to Photos</span>
      </Button>
      <ConfirmButton
        size="sm"
        variant="ghost"
        disabled={actions.busy}
        confirmLabel={`Delete ${ids.length} for good?`}
        onConfirm={() => void actions.deleteForever(ids).then(selection.clear)}
      >
        <Trash2 />
        <span className="hidden sm:inline">Delete for good</span>
      </ConfirmButton>
    </>
  );
}
