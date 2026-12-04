import type { ReactNode } from "react";
import type { PickerLook } from "~/features/issues/components/picker-trigger";
import type { Label } from "~/features/issues/use-board-data";
import { pickerTrigger } from "~/features/issues/components/picker-trigger";
import { Icon } from "~/ui/Icon";
import { Picker } from "~/ui/Picker";
import { toneDot } from "~/ui/tone-classes";

export function LabelsPicker({
  labels,
  value,
  onChange,
  look = "chip",
  children,
}: {
  labels: Label[];
  value: string[];
  onChange: (labelIds: string[]) => void;
  look?: PickerLook;
  // Replaces the default trigger content, like the icons on a board card.
  children?: ReactNode;
}) {
  const picked = labels.filter((l) => value.includes(l.id));
  return (
    <Picker
      multiple
      title="Labels"
      selected={value}
      onPick={(id) =>
        onChange(
          value.includes(id) ? value.filter((v) => v !== id) : [...value, id],
        )
      }
      options={labels.map((l) => ({
        value: l.id,
        label: l.name,
        icon: (
          <span
            aria-hidden
            className={`size-2 rounded-full ${toneDot[l.tone]}`}
          />
        ),
      }))}
      trigger={
        <button
          type="button"
          className={pickerTrigger[look]}
          aria-label="Change labels"
        >
          {children ??
            (picked.length === 0 ? (
              <>
                <Icon name="tag" className="size-3.5" />
                <span>Labels</span>
              </>
            ) : (
              <>
                <span className="flex -space-x-0.5" aria-hidden>
                  {picked.slice(0, 4).map((l) => (
                    <span
                      key={l.id}
                      className={`ring-surface size-2 rounded-full ring-2 ${toneDot[l.tone]}`}
                    />
                  ))}
                </span>
                <span className="truncate">
                  {picked.map((l) => l.name).join(", ")}
                </span>
              </>
            ))}
        </button>
      }
    />
  );
}
