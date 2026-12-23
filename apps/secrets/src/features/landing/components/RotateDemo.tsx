import { useState } from "react";
import { RotateCcw } from "lucide-react";
import { RotateRow } from "~/features/landing/components/RotateRow";
import { peeter, seenItems } from "~/features/landing/demo-team";

// The rotation list for the visitor to clear: save a new value, or say that none is needed.
export function RotateDemo() {
  const [cleared, setCleared] = useState<string[]>([]);
  const [editing, setEditing] = useState<string | null>(seenItems[0]!.id);
  const left = seenItems.filter((item) => !cleared.includes(item.id));

  function clear(id: string) {
    setCleared([...cleared, id]);
    setEditing(null);
  }

  return (
    <div className="secrets-panel rounded-panel flex min-h-112 flex-col px-4 py-4 sm:px-6 sm:py-5">
      <p aria-live="polite" className="text-fg-muted pb-1 text-sm font-medium">
        {left.length === 0
          ? "Nothing to rotate. Every secret changed after the last revoke."
          : `${left.length} to rotate, ${peeter.name} could see ${left.length === 1 ? "it" : "them"}`}
      </p>
      <ul className="flex flex-col">
        {seenItems.map((item) => (
          <RotateRow
            key={item.id}
            item={item}
            cleared={cleared.includes(item.id)}
            editing={editing === item.id}
            onEdit={() => setEditing(editing === item.id ? null : item.id)}
            onClear={() => clear(item.id)}
          />
        ))}
      </ul>
      {cleared.length > 0 ? (
        <button
          type="button"
          onClick={() => {
            setCleared([]);
            setEditing(seenItems[0]!.id);
          }}
          className="text-fg-muted hover:text-fg mt-auto flex h-11 w-fit cursor-pointer items-center gap-2 text-sm font-medium transition-colors duration-150"
        >
          <RotateCcw className="size-4" />
          Start over
        </button>
      ) : null}
    </div>
  );
}
