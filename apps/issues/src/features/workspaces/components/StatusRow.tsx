import type { State } from "~/features/issues/use-board-data";
import type { Tone } from "~/features/workspaces/workspaces";
import { useState } from "react";
import { StateIcon } from "~/features/issues/components/StateIcon";
import { toneNames } from "~/features/workspaces/workspaces";
import { Icon } from "~/ui/Icon";
import { Picker } from "~/ui/Picker";

const iconBase =
  "rounded-chip text-fg-subtle hover:bg-raised grid size-7 cursor-pointer place-items-center transition-colors disabled:pointer-events-none disabled:opacity-30";
const iconButton = `${iconBase} hover:text-fg`;

export function StatusRow({
  state,
  manage,
  first,
  last,
  onSave,
  onMove,
  onDelete,
}: {
  state: State;
  manage: boolean;
  first: boolean;
  last: boolean;
  onSave: (change: { name: string; tone: Tone }) => void;
  onMove: (direction: "up" | "down") => void;
  onDelete: () => void;
}) {
  const [name, setName] = useState(state.name);

  if (!manage)
    return (
      <li className="flex items-center gap-3 px-4 py-2.5">
        <StateIcon kind={state.kind} tone={state.tone} />
        <span className="text-sm">{state.name}</span>
      </li>
    );

  const saveName = () => {
    const next = name.trim();
    if (!next) setName(state.name);
    else if (next !== state.name) onSave({ name: next, tone: state.tone });
  };

  return (
    <li className="flex items-center gap-2 px-2.5 py-1">
      <Picker
        title="Color"
        trigger={
          <button
            type="button"
            aria-label={`Color of ${state.name}`}
            className={iconButton}
          >
            <StateIcon kind={state.kind} tone={state.tone} />
          </button>
        }
        options={toneNames.map((t) => ({
          value: t,
          label: t.charAt(0).toUpperCase() + t.slice(1),
          icon: <StateIcon kind={state.kind} tone={t} />,
        }))}
        selected={[state.tone]}
        onPick={(value) => {
          const tone = toneNames.find((t) => t === value);
          if (tone && tone !== state.tone) onSave({ name: state.name, tone });
        }}
      />
      <input
        value={name}
        onChange={(e) => setName(e.target.value)}
        onBlur={saveName}
        onKeyDown={(e) => {
          if (e.key === "Enter") e.currentTarget.blur();
          if (e.key === "Escape") {
            setName(state.name);
            e.currentTarget.blur();
          }
        }}
        aria-label={`Name of ${state.name}`}
        maxLength={32}
        className="rounded-chip hover:bg-raised/60 focus:bg-raised min-w-0 flex-1 bg-transparent px-1.5 py-1 text-sm transition-colors outline-none"
      />
      {!(first && last) && (
        <>
          <button
            type="button"
            aria-label={`Move ${state.name} up`}
            disabled={first}
            onClick={() => onMove("up")}
            className={iconButton}
          >
            <Icon name="up" className="size-3.5" />
          </button>
          <button
            type="button"
            aria-label={`Move ${state.name} down`}
            disabled={last}
            onClick={() => onMove("down")}
            className={iconButton}
          >
            <Icon name="down" className="size-3.5" />
          </button>
          <button
            type="button"
            aria-label={`Delete ${state.name}`}
            onClick={onDelete}
            className={`${iconBase} hover:text-danger`}
          >
            <Icon name="trash" className="size-3.5" />
          </button>
        </>
      )}
    </li>
  );
}
