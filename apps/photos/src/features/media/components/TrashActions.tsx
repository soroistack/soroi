import type { Selection } from "~/features/media/use-selection";
import { Button, ConfirmButton } from "@soroi/ui";
import { RotateCcw, Trash2 } from "lucide-react";
import { useMediaActions } from "~/features/media/use-media-actions";

export function TrashActions({ selection }: { selection: Selection }) {
  const actions = useMediaActions();
  const ids = [...selection.ids];
  return (
    <>
      <Button
        size="sm"
        variant="ghost"
        disabled={actions.busy}
        onClick={() => void actions.restore(ids).then(selection.clear)}
      >
        <RotateCcw />
        Restore
      </Button>
      <ConfirmButton
        size="sm"
        variant="ghost"
        disabled={actions.busy}
        confirmLabel={`Delete ${ids.length} for good?`}
        onConfirm={() => void actions.deleteForever(ids).then(selection.clear)}
      >
        <Trash2 />
        Delete for good
      </ConfirmButton>
    </>
  );
}
