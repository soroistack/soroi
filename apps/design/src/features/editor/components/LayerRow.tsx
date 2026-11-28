import type { DesignNode } from "~/features/design/design";
import type { DocIndex } from "~/features/design/doc-index";
import type { DropZone } from "~/features/editor/edit-ops";
import { useState } from "react";
import {
  ChevronRight,
  Circle,
  Component,
  Diamond,
  Eye,
  EyeOff,
  Frame,
  Image,
  Lock,
  LockOpen,
  Smile,
  Square,
  Type,
} from "lucide-react";
import { childrenIn } from "~/features/design/doc-index";
import { moveLayerOps } from "~/features/editor/edit-ops";
import { updateProps } from "~/features/editor/node-updates";
import { useEditorStore } from "~/features/editor/use-editor";
import { cn } from "~/ui/class-names";

const ICONS = {
  frame: Frame,
  rect: Square,
  ellipse: Circle,
  text: Type,
  instance: Diamond,
  icon: Smile,
  image: Image,
};

const DRAG_TYPE = "application/x-kata-layer";

export function LayerRow({
  node,
  index,
  depth,
  selected,
  reveal,
}: {
  node: DesignNode;
  index: DocIndex;
  depth: number;
  selected: Set<string>;
  // Ancestors of the selection. They open by themselves, so the selected row is in view, like Figma.
  reveal: Set<string>;
}) {
  const store = useEditorStore();
  const [toggled, setOpen] = useState<boolean | null>(null);
  const open = toggled ?? (depth < 1 || reveal.has(node.id));
  const [renaming, setRenaming] = useState(false);
  const [drop, setDrop] = useState<DropZone | null>(null);
  // Drawing order puts the top layer last; the list shows it first, like Figma.
  const children =
    node.type === "frame" ? [...childrenIn(index, node.id)].reverse() : [];
  const Icon = node.props.isComponent ? Component : ICONS[node.type];
  const isSelected = selected.has(node.id);
  const isComponentish = node.props.isComponent || node.type === "instance";
  const hidden = node.props.hidden ?? false;
  const locked = node.props.locked ?? false;

  function zoneAt(event: React.DragEvent<HTMLDivElement>): DropZone {
    const box = event.currentTarget.getBoundingClientRect();
    const ratio = (event.clientY - box.top) / box.height;
    if (node.type === "frame" && ratio > 0.25 && ratio < 0.75) return "inside";
    return ratio < 0.5 ? "above" : "below";
  }

  return (
    <li>
      <div
        draggable={!renaming}
        data-layer-id={node.id}
        data-layer-name={node.name}
        aria-selected={isSelected}
        className={cn(
          "group relative mx-1.5 flex h-7 cursor-default items-center gap-1 rounded-lg pr-1.5 text-xs select-none",
          isSelected
            ? "bg-select/15 text-fg"
            : "text-fg-muted hover:bg-raised/70",
          drop === "inside" && "ring-select ring-2 ring-inset",
          hidden && "opacity-50",
        )}
        style={{ paddingLeft: 6 + depth * 14 }}
        onClick={(event) => {
          const current = store.getState().selection;
          store.set({
            selection: event.shiftKey
              ? current.includes(node.id)
                ? current.filter((id) => id !== node.id)
                : [...current, node.id]
              : [node.id],
          });
        }}
        onDoubleClick={() => setRenaming(true)}
        onMouseEnter={() => store.set({ hoverId: node.id })}
        onMouseLeave={() => store.set({ hoverId: null })}
        onDragStart={(event) => {
          event.dataTransfer.setData(DRAG_TYPE, node.id);
          event.dataTransfer.effectAllowed = "move";
        }}
        onDragOver={(event) => {
          if (!event.dataTransfer.types.includes(DRAG_TYPE)) return;
          event.preventDefault();
          setDrop(zoneAt(event));
        }}
        onDragLeave={() => setDrop(null)}
        onDrop={(event) => {
          event.preventDefault();
          setDrop(null);
          const id = event.dataTransfer.getData(DRAG_TYPE);
          const ops = moveLayerOps(
            store.getState().doc,
            id,
            node.id,
            zoneAt(event),
          );
          if (ops) store.apply(ops, { select: [id] });
        }}
      >
        {drop === "above" || drop === "below" ? (
          <span
            className={cn(
              "bg-select pointer-events-none absolute right-1 h-0.5 rounded-full",
              drop === "above" ? "-top-px" : "-bottom-px",
            )}
            style={{ left: 6 + depth * 14 }}
          />
        ) : null}
        <button
          type="button"
          aria-label={open ? "Collapse" : "Expand"}
          className={cn(
            "text-fg-subtle grid size-4 shrink-0 cursor-pointer place-items-center",
            children.length === 0 && "invisible",
          )}
          onClick={(event) => {
            event.stopPropagation();
            setOpen(!open);
          }}
        >
          <ChevronRight
            className={cn("size-3 transition-transform", open && "rotate-90")}
          />
        </button>
        <Icon
          className={cn(
            "size-3.5 shrink-0",
            isComponentish ? "text-accent" : "text-fg-subtle",
          )}
        />
        {renaming ? (
          <input
            autoFocus
            defaultValue={node.name}
            aria-label="Layer name"
            className="bg-surface border-select min-w-0 flex-1 rounded-sm border px-1 text-xs outline-none"
            onClick={(event) => event.stopPropagation()}
            onBlur={(event) => {
              setRenaming(false);
              const name = event.currentTarget.value.trim();
              if (name && name !== node.name)
                store.apply([{ op: "update", id: node.id, patch: { name } }]);
            }}
            onKeyDown={(event) => {
              event.stopPropagation();
              if (event.key === "Enter") event.currentTarget.blur();
              if (event.key === "Escape") setRenaming(false);
            }}
          />
        ) : (
          <span
            className={cn(
              "min-w-0 flex-1 truncate",
              isComponentish && "text-accent",
            )}
          >
            {node.name}
          </span>
        )}
        <button
          type="button"
          aria-label={locked ? "Unlock" : "Lock"}
          title={locked ? "Unlock (Shift+Ctrl+L)" : "Lock (Shift+Ctrl+L)"}
          className={cn(
            "hover:text-fg grid size-5 shrink-0 cursor-pointer place-items-center rounded-md",
            locked
              ? "text-fg-muted"
              : "text-fg-subtle invisible group-hover:visible",
          )}
          onClick={(event) => {
            event.stopPropagation();
            updateProps(store, node, { locked: locked ? undefined : true });
          }}
        >
          {locked ? (
            <Lock className="size-3" />
          ) : (
            <LockOpen className="size-3" />
          )}
        </button>
        <button
          type="button"
          aria-label={hidden ? "Show" : "Hide"}
          title={hidden ? "Show (Shift+Ctrl+H)" : "Hide (Shift+Ctrl+H)"}
          className={cn(
            "hover:text-fg grid size-5 shrink-0 cursor-pointer place-items-center rounded-md",
            hidden
              ? "text-fg-muted"
              : "text-fg-subtle invisible group-hover:visible",
          )}
          onClick={(event) => {
            event.stopPropagation();
            updateProps(store, node, { hidden: hidden ? undefined : true });
          }}
        >
          {hidden ? <EyeOff className="size-3" /> : <Eye className="size-3" />}
        </button>
      </div>
      {open && children.length > 0 ? (
        <ul>
          {children.map((child) => (
            <LayerRow
              key={child.id}
              node={child}
              index={index}
              depth={depth + 1}
              selected={selected}
              reveal={reveal}
            />
          ))}
        </ul>
      ) : null}
    </li>
  );
}
