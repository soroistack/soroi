import type { ReactNode } from "react";
import type { PickerLook } from "~/features/issues/components/picker-trigger";
import type { Member } from "~/features/issues/use-board-data";
import { displayName } from "~/features/accounts/accounts";
import { pickerTrigger } from "~/features/issues/components/picker-trigger";
import { Avatar } from "~/ui/Avatar";
import { Picker } from "~/ui/Picker";

const NOBODY = "nobody";

export function AssigneePicker({
  members,
  value,
  onChange,
  viewerId,
  look = "chip",
  children,
}: {
  members: Member[];
  value: string | null;
  onChange: (userId: string | null) => void;
  viewerId: string;
  look?: PickerLook;
  // Replaces the default trigger content, like the icons on a board card.
  children?: ReactNode;
}) {
  const current = members.find((m) => m.id === value) ?? null;
  // The viewer comes first, because "assign to me" is the common case.
  const ordered = [
    ...members.filter((m) => m.id === viewerId),
    ...members.filter((m) => m.id !== viewerId),
  ];
  return (
    <Picker
      title="Assignee"
      selected={[value ?? NOBODY]}
      onPick={(v) => onChange(v === NOBODY ? null : v)}
      options={[
        { value: NOBODY, label: "No assignee", icon: <Avatar user={null} /> },
        ...ordered.map((m) => ({
          value: m.id,
          label: m.id === viewerId ? `${displayName(m)} (you)` : displayName(m),
          icon: <Avatar user={m} />,
        })),
      ]}
      trigger={
        <button
          type="button"
          className={pickerTrigger[look]}
          aria-label="Change assignee"
        >
          {children ?? (
            <>
              <Avatar user={current} />
              <span className="truncate">
                {current ? displayName(current) : "No assignee"}
              </span>
            </>
          )}
        </button>
      }
    />
  );
}
