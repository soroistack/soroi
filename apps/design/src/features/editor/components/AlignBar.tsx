import type { AlignEdge } from "~/features/editor/edit-ops";
import {
  AlignCenterHorizontal,
  AlignCenterVertical,
  AlignEndHorizontal,
  AlignEndVertical,
  AlignHorizontalSpaceAround,
  AlignStartHorizontal,
  AlignStartVertical,
  AlignVerticalSpaceAround,
} from "lucide-react";
import { commands } from "~/features/editor/editor-commands";
import { useEditorStore } from "~/features/editor/use-editor";

const EDGES: {
  edge: AlignEdge;
  label: string;
  keys: string;
  Icon: typeof AlignStartVertical;
}[] = [
  {
    edge: "left",
    label: "Align left",
    keys: "Alt A",
    Icon: AlignStartVertical,
  },
  {
    edge: "center",
    label: "Align horizontal centers",
    keys: "Alt H",
    Icon: AlignCenterVertical,
  },
  {
    edge: "right",
    label: "Align right",
    keys: "Alt D",
    Icon: AlignEndVertical,
  },
  {
    edge: "top",
    label: "Align top",
    keys: "Alt W",
    Icon: AlignStartHorizontal,
  },
  {
    edge: "middle",
    label: "Align vertical centers",
    keys: "Alt V",
    Icon: AlignCenterHorizontal,
  },
  {
    edge: "bottom",
    label: "Align bottom",
    keys: "Alt S",
    Icon: AlignEndHorizontal,
  },
];

const BUTTON =
  "grid size-7 cursor-pointer place-items-center rounded-lg text-fg-muted transition-colors hover:bg-raised hover:text-fg disabled:cursor-default disabled:opacity-30 disabled:hover:bg-transparent";

// Figma's align row. One layer aligns to its parent frame; several align to each other.
export function AlignBar({ count }: { count: number }) {
  const store = useEditorStore();
  return (
    <div className="border-line flex items-center justify-between border-b px-2 py-1.5">
      {EDGES.map(({ edge, label, keys, Icon }) => (
        <button
          key={edge}
          type="button"
          aria-label={label}
          title={`${label} (${keys})`}
          className={BUTTON}
          onClick={() => commands.align(store, edge)}
        >
          <Icon className="size-4" />
        </button>
      ))}
      <span className="bg-line h-5 w-px" />
      <button
        type="button"
        aria-label="Distribute horizontal spacing"
        title="Distribute horizontal spacing"
        disabled={count < 3}
        className={BUTTON}
        onClick={() => commands.distribute(store, "x")}
      >
        <AlignHorizontalSpaceAround className="size-4" />
      </button>
      <button
        type="button"
        aria-label="Distribute vertical spacing"
        title="Distribute vertical spacing"
        disabled={count < 3}
        className={BUTTON}
        onClick={() => commands.distribute(store, "y")}
      >
        <AlignVerticalSpaceAround className="size-4" />
      </button>
    </div>
  );
}
