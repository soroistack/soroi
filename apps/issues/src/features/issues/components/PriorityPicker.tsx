import type { ReactNode } from "react";
import type { PickerLook } from "~/features/issues/components/picker-trigger";
import type { Priority } from "~/features/issues/issues";
import { pickerTrigger } from "~/features/issues/components/picker-trigger";
import { PriorityIcon } from "~/features/issues/components/PriorityIcon";
import { priorities, priorityName } from "~/features/issues/issues";
import { Picker } from "~/ui/Picker";

export function PriorityPicker({
  value,
  onChange,
  look = "chip",
  children,
}: {
  value: number;
  onChange: (priority: Priority) => void;
  look?: PickerLook;
  // Replaces the default trigger content, like the icons on a board card.
  children?: ReactNode;
}) {
  return (
    <Picker
      title="Priority"
      selected={[String(value)]}
      onPick={(v) => {
        const picked = priorities.find((p) => String(p.value) === v);
        if (picked) onChange(picked.value);
      }}
      options={priorities.map((p) => ({
        value: String(p.value),
        label: p.name,
        hint: String(p.value),
        icon: <PriorityIcon priority={p.value} />,
      }))}
      trigger={
        <button
          type="button"
          className={pickerTrigger[look]}
          aria-label="Change priority"
        >
          {children ?? (
            <>
              <PriorityIcon priority={value} />
              <span className="truncate">{priorityName(value)}</span>
            </>
          )}
        </button>
      }
    />
  );
}
