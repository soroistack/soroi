import type { PickerLook } from "~/features/issues/components/picker-trigger";
import type { State } from "~/features/issues/use-board-data";
import { pickerTrigger } from "~/features/issues/components/picker-trigger";
import { StateIcon } from "~/features/issues/components/StateIcon";
import { Picker } from "~/ui/Picker";

export function StatusPicker({
  states,
  value,
  onChange,
  look = "chip",
}: {
  states: State[];
  value: string;
  onChange: (stateId: string) => void;
  look?: PickerLook;
}) {
  const current = states.find((s) => s.id === value);
  return (
    <Picker
      title="Status"
      selected={[value]}
      onPick={onChange}
      options={states.map((s, i) => ({
        value: s.id,
        label: s.name,
        hint: String(i + 1),
        icon: <StateIcon kind={s.kind} tone={s.tone} />,
      }))}
      trigger={
        <button
          type="button"
          className={pickerTrigger[look]}
          aria-label="Change status"
        >
          {current && <StateIcon kind={current.kind} tone={current.tone} />}
          <span className="truncate">{current?.name ?? "Status"}</span>
        </button>
      }
    />
  );
}
