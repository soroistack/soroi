import type { PointerEvent as ReactPointerEvent } from "react";
import type { CopyInput } from "~/features/copies/copy";
import type { BlockAdjust, BlockId } from "~/features/designs/adjust";
import type { DesignSpec } from "~/features/designs/spec";
import type { Format } from "~/features/export/formats";
import type { Language } from "~/features/languages/language";
import { useRef } from "react";
import { BLOCKS, blockAdjust, LIMITS } from "~/features/designs/adjust";
import { PostCanvas } from "~/features/designs/components/PostCanvas";

// Pixels the pointer must travel before a press counts as a drag. Less is a click that selects.
const DRAG_THRESHOLD = 3;

function clamp(value: number) {
  return Math.max(-LIMITS.offset, Math.min(LIMITS.offset, value));
}

// The design at one size. Click a block to select it, drag to move it, arrow keys to nudge it.
export function EditorStage({
  spec,
  copy,
  brand,
  language,
  format,
  scope,
  selected,
  onSelect,
  onAdjust,
}: {
  spec: DesignSpec;
  copy: CopyInput | null;
  brand: string;
  language: Language | null;
  format: Format;
  scope: string;
  selected: BlockId | null;
  onSelect: (block: BlockId | null) => void;
  // `done` is false while a drag runs, so the parent saves only once at the end.
  onAdjust: (block: BlockId, value: BlockAdjust, done: boolean) => void;
}) {
  const canvas = useRef<HTMLDivElement>(null);
  const drag = useRef<{
    block: BlockId;
    startX: number;
    startY: number;
    from: BlockAdjust;
    moved: boolean;
    last: BlockAdjust;
  } | null>(null);

  // A size edit starts from what the size shows now: its own edit, else the one for all sizes.
  const current = (block: BlockId) =>
    blockAdjust(spec.adjust, scope === "all" ? undefined : scope, block);

  function unit() {
    const rect = canvas.current?.getBoundingClientRect();
    return rect ? Math.min(rect.width, rect.height) / 100 : 1;
  }

  function onPointerDown(event: ReactPointerEvent<HTMLDivElement>) {
    const target = (event.target as HTMLElement).closest<HTMLElement>(
      "[data-block]",
    );
    const block = target?.dataset.block as BlockId | undefined;
    if (!block || !BLOCKS.includes(block)) {
      onSelect(null);
      return;
    }
    onSelect(block);
    event.currentTarget.setPointerCapture(event.pointerId);
    const from = current(block);
    drag.current = {
      block,
      startX: event.clientX,
      startY: event.clientY,
      from,
      moved: false,
      last: from,
    };
  }

  function onPointerMove(event: ReactPointerEvent<HTMLDivElement>) {
    const state = drag.current;
    if (!state) return;
    const dx = event.clientX - state.startX;
    const dy = event.clientY - state.startY;
    if (!state.moved && Math.hypot(dx, dy) < DRAG_THRESHOLD) return;
    state.moved = true;
    const size = unit();
    state.last = {
      ...state.from,
      x: clamp(state.from.x + dx / size),
      y: clamp(state.from.y + dy / size),
    };
    onAdjust(state.block, state.last, false);
  }

  function onPointerUp() {
    const state = drag.current;
    drag.current = null;
    if (state?.moved) onAdjust(state.block, state.last, true);
  }

  function onKeyDown(event: React.KeyboardEvent<HTMLDivElement>) {
    if (event.key === "Escape") {
      onSelect(null);
      return;
    }
    if (!selected) return;
    const step = event.shiftKey ? 2 : 0.5;
    const moves: Record<string, [number, number]> = {
      ArrowLeft: [-step, 0],
      ArrowRight: [step, 0],
      ArrowUp: [0, -step],
      ArrowDown: [0, step],
    };
    const move = moves[event.key];
    if (!move) return;
    event.preventDefault();
    const from = current(selected);
    onAdjust(
      selected,
      { ...from, x: clamp(from.x + move[0]), y: clamp(from.y + move[1]) },
      true,
    );
  }

  return (
    <div
      role="application"
      aria-label="Design canvas. Click a block to select it, drag or use the arrow keys to move it."
      tabIndex={0}
      data-selected={selected ?? undefined}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      onKeyDown={onKeyDown}
      className="editor-stage design-card rounded-control focus-visible:outline-accent mx-auto touch-none overflow-hidden select-none focus-visible:outline-2 focus-visible:outline-offset-4"
      style={{
        width: `min(100%, calc(68vh * ${format.width / format.height}))`,
      }}
    >
      <PostCanvas
        ref={canvas}
        spec={spec}
        copy={copy}
        brand={brand}
        language={language}
        width={format.width}
        height={format.height}
        formatId={format.id}
      />
    </div>
  );
}
