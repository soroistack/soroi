import type { EditPlan } from "~/features/editing/edit-plan";
import { useState } from "react";
import { Thumbnail } from "~/features/editor/components/Thumbnail";
import { useEditor } from "~/features/editor/editor-context";

/** Moves the pages at `moved` (positions) to just before position `before`. */
function movePages(plan: EditPlan, moved: number[], before: number): EditPlan {
  const set = new Set(moved);
  const kept = plan.pages.filter((_, at) => !set.has(at));
  const taken = plan.pages.filter((_, at) => set.has(at));
  const insertAt = plan.pages
    .slice(0, before)
    .filter((_, at) => !set.has(at)).length;
  return {
    ...plan,
    pages: [...kept.slice(0, insertAt), ...taken, ...kept.slice(insertAt)],
  };
}

// The page thumbnails. Drag them to reorder; select them for the page actions in the toolbar.
export function ThumbnailRail({
  current,
  selected,
  onSelect,
  onOpen,
}: {
  current: number;
  selected: number[];
  onSelect: (positions: number[]) => void;
  onOpen: (position: number) => void;
}) {
  const { plan, sources, change } = useEditor();
  const [dragged, setDragged] = useState<number[] | null>(null);
  const [dropAt, setDropAt] = useState<number | null>(null);
  const [anchor, setAnchor] = useState(0);

  function click(position: number, event: React.MouseEvent) {
    if (event.shiftKey) {
      const [from, to] = [
        Math.min(anchor, position),
        Math.max(anchor, position),
      ];
      onSelect(Array.from({ length: to - from + 1 }, (_, at) => from + at));
      return;
    }
    setAnchor(position);
    if (event.metaKey || event.ctrlKey) {
      onSelect(
        selected.includes(position)
          ? selected.filter((at) => at !== position)
          : [...selected, position].sort((a, b) => a - b),
      );
      return;
    }
    onSelect([position]);
    onOpen(position);
  }

  function drop(before: number) {
    if (dragged) {
      change((current) => movePages(current, dragged, before));
      const moved = dragged.length;
      const start = before - dragged.filter((at) => at < before).length;
      onSelect(Array.from({ length: moved }, (_, at) => start + at));
    }
    setDragged(null);
    setDropAt(null);
  }

  return (
    <nav
      aria-label="Pages"
      className="bg-surface flex w-40 shrink-0 flex-col gap-1 overflow-y-auto p-2"
      onDragOver={(event) => {
        event.preventDefault();
        setDropAt(plan.pages.length);
      }}
      onDrop={(event) => {
        event.preventDefault();
        drop(plan.pages.length);
      }}
    >
      {plan.pages.map((pageRef, position) => (
        <Thumbnail
          key={`${pageRef.source}:${pageRef.index}`}
          source={sources[pageRef.source]!}
          pageRef={pageRef}
          position={position}
          current={position === current}
          selected={selected.includes(position)}
          dropBefore={dragged !== null && dropAt === position}
          onClick={(event) => click(position, event)}
          onDragStart={(event) => {
            event.dataTransfer.effectAllowed = "move";
            setDragged(selected.includes(position) ? selected : [position]);
          }}
          onDragOver={(event) => {
            event.preventDefault();
            event.stopPropagation();
            const box = event.currentTarget.getBoundingClientRect();
            setDropAt(
              event.clientY < box.top + box.height / 2
                ? position
                : position + 1,
            );
          }}
          onDrop={(event) => {
            event.preventDefault();
            event.stopPropagation();
            drop(dropAt ?? position);
          }}
        />
      ))}
      {dragged !== null && dropAt === plan.pages.length ? (
        <span className="bg-accent mx-2 h-0.5 rounded-full" />
      ) : null}
    </nav>
  );
}
