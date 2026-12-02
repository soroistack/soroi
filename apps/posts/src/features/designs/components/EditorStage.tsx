import type {
  KeyboardEvent as ReactKeyboardEvent,
  PointerEvent as ReactPointerEvent,
  RefObject,
} from "react";
import type { CopyInput } from "~/features/copies/copy";
import type { Handle } from "~/features/designs/components/EditorOverlay";
import type { Gap, Guide, Rect } from "~/features/designs/snap";
import type { DesignSpec, Frame } from "~/features/designs/spec";
import type { Format } from "~/features/export/formats";
import type { Language } from "~/features/languages/language";
import { useRef, useState } from "react";
import { EditorOverlay } from "~/features/designs/components/EditorOverlay";
import { PostCanvas } from "~/features/designs/components/PostCanvas";
import { framesFor } from "~/features/designs/layout";
import { neighborGaps, snapMove, withGap } from "~/features/designs/snap";

// Pixels on screen before a press becomes a drag, and the snap distance.
const DRAG_START = 3;
const SNAP = 6;
const MIN_SIZE = 8;

type Drag =
  | {
      kind: "move";
      ids: string[];
      startX: number;
      startY: number;
      scale: number;
      frames: Record<string, Frame>;
      group: Rect;
      others: Rect[];
      moved: boolean;
      last: Record<string, Frame>;
    }
  | {
      kind: "resize";
      id: string;
      handle: Handle;
      text: boolean;
      startX: number;
      startY: number;
      scale: number;
      frame: Frame;
      rect: Rect;
      last: Record<string, Frame>;
    };

function union(rects: Rect[]): Rect {
  const x = Math.min(...rects.map((rect) => rect.x));
  const y = Math.min(...rects.map((rect) => rect.y));
  const right = Math.max(...rects.map((rect) => rect.x + rect.w));
  const bottom = Math.max(...rects.map((rect) => rect.y + rect.h));
  return { x, y, w: right - x, h: bottom - y };
}

// The design at one size. Click selects (Shift adds), drag moves with snapping (Alt turns it
// off), handles resize, double-click edits text, arrow keys nudge.
export function EditorStage({
  spec,
  copy,
  brand,
  language,
  format,
  canvasRef,
  rects,
  measure,
  selected,
  editingId,
  onSelect,
  onEditStart,
  onEditDone,
  onFrames,
  onDelete,
  onDuplicate,
  onUndo,
  onRedo,
}: {
  spec: DesignSpec;
  copy: CopyInput | null;
  brand: string;
  language: Language | null;
  format: Format;
  canvasRef: RefObject<HTMLDivElement | null>;
  rects: Record<string, Rect>;
  measure: () => Record<string, Rect>;
  selected: string[];
  editingId: string | null;
  onSelect: (ids: string[]) => void;
  onEditStart: (id: string) => void;
  onEditDone: (id: string, text: string) => void;
  // `done` is false while a drag runs, so the parent records history and saves once at the end.
  onFrames: (changes: Record<string, Frame>, done: boolean) => void;
  onDelete: () => void;
  onDuplicate: () => void;
  onUndo: () => void;
  onRedo: () => void;
}) {
  const drag = useRef<Drag | null>(null);
  const [guides, setGuides] = useState<Guide[]>([]);
  const [dragGaps, setDragGaps] = useState<Gap[]>([]);
  const [dragging, setDragging] = useState(false);
  const canvas = { w: format.width, h: format.height };

  function scaleNow() {
    const box = canvasRef.current?.getBoundingClientRect();
    return box ? box.width / format.width : 1;
  }

  function onPointerDown(event: ReactPointerEvent<HTMLDivElement>) {
    if (event.button !== 0) return;
    const target = event.target as HTMLElement;
    if (editingId && target.closest(`[data-node="${editingId}"]`)) return;
    const id = target.closest<HTMLElement>("[data-node]")?.dataset.node;
    if (!id) {
      onSelect([]);
      return;
    }
    let ids = selected;
    if (event.shiftKey) {
      ids = selected.includes(id)
        ? selected.filter((item) => item !== id)
        : [...selected, id];
      onSelect(ids);
      return;
    }
    if (!selected.includes(id)) {
      ids = [id];
      onSelect(ids);
    }
    const measured = measure();
    const moving = ids
      .map((item) => measured[item])
      .filter((rect): rect is Rect => Boolean(rect));
    if (moving.length === 0) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    const frames = framesFor(spec, format);
    drag.current = {
      kind: "move",
      ids,
      startX: event.clientX,
      startY: event.clientY,
      scale: scaleNow(),
      frames: Object.fromEntries(ids.map((item) => [item, frames[item]!])),
      group: union(moving),
      others: Object.entries(measured)
        .filter(([item]) => !ids.includes(item))
        .map(([, rect]) => rect),
      moved: false,
      last: {},
    };
  }

  function onHandleDown(handle: Handle, event: ReactPointerEvent) {
    event.stopPropagation();
    const id = selected[0];
    const node = spec.nodes.find((item) => item.id === id);
    const rect = id ? measure()[id] : undefined;
    if (!id || !node || !rect) return;
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
    drag.current = {
      kind: "resize",
      id,
      handle,
      text: node.type === "text",
      startX: event.clientX,
      startY: event.clientY,
      scale: scaleNow(),
      frame: framesFor(spec, format)[id]!,
      rect,
      last: {},
    };
    setDragging(true);
  }

  function onPointerMove(event: ReactPointerEvent) {
    const state = drag.current;
    if (!state) return;
    const dx = (event.clientX - state.startX) / state.scale;
    const dy = (event.clientY - state.startY) / state.scale;
    if (state.kind === "move") {
      if (
        !state.moved &&
        Math.hypot(dx * state.scale, dy * state.scale) < DRAG_START
      )
        return;
      if (!state.moved) setDragging(true);
      state.moved = true;
      const proposed = {
        ...state.group,
        x: state.group.x + dx,
        y: state.group.y + dy,
      };
      const snap = event.altKey
        ? { dx: 0, dy: 0, guides: [], gaps: [] }
        : snapMove(proposed, state.others, canvas, SNAP / state.scale);
      state.last = Object.fromEntries(
        state.ids.map((id) => {
          const frame = state.frames[id]!;
          return [
            id,
            { ...frame, x: frame.x + dx + snap.dx, y: frame.y + dy + snap.dy },
          ];
        }),
      );
      setGuides(snap.guides);
      setDragGaps(snap.gaps);
      onFrames(state.last, false);
      return;
    }
    state.last = { [state.id]: resized(state, dx, dy, event.shiftKey) };
    onFrames(state.last, false);
  }

  function onPointerUp() {
    const state = drag.current;
    drag.current = null;
    setGuides([]);
    setDragGaps([]);
    setDragging(false);
    if (state && Object.keys(state.last).length > 0) onFrames(state.last, true);
  }

  function nudge(x: number, y: number) {
    const frames = framesFor(spec, format);
    onFrames(
      Object.fromEntries(
        selected.map((id) => {
          const frame = frames[id]!;
          return [id, { ...frame, x: frame.x + x, y: frame.y + y }];
        }),
      ),
      true,
    );
  }

  function onKeyDown(event: ReactKeyboardEvent<HTMLDivElement>) {
    if (editingId) return;
    const mod = event.metaKey || event.ctrlKey;
    if (mod && event.key.toLowerCase() === "z") {
      event.preventDefault();
      if (event.shiftKey) onRedo();
      else onUndo();
      return;
    }
    if (event.key === "Escape") {
      onSelect([]);
      return;
    }
    if (selected.length === 0) return;
    if (mod && event.key.toLowerCase() === "d") {
      event.preventDefault();
      onDuplicate();
      return;
    }
    if (event.key === "Delete" || event.key === "Backspace") {
      event.preventDefault();
      onDelete();
      return;
    }
    if (event.key === "Enter" && selected.length === 1) {
      event.preventDefault();
      onEditStart(selected[0]!);
      return;
    }
    const step = event.shiftKey ? 10 : 2;
    const moves: Record<string, [number, number]> = {
      ArrowLeft: [-step, 0],
      ArrowRight: [step, 0],
      ArrowUp: [0, -step],
      ArrowDown: [0, step],
    };
    const move = moves[event.key];
    if (!move) return;
    event.preventDefault();
    nudge(move[0], move[1]);
  }

  // A single selection shows its gaps to neighbors and edges. Click one to type the size.
  const single = selected.length === 1 ? rects[selected[0]!] : undefined;
  const staticGaps =
    single && !dragging && !editingId
      ? neighborGaps(
          single,
          Object.entries(rects)
            .filter(([id]) => id !== selected[0])
            .map(([, rect]) => rect),
          canvas,
        )
      : [];
  const gaps = dragging
    ? dragGaps.map((gap) => ({ gap, editable: false }))
    : staticGaps.map((gap) => ({ gap, editable: true }));

  function setGap(gap: Gap, value: number) {
    const id = selected[0];
    if (!id || !single) return;
    const moved = withGap(single, gap, value);
    const frame = framesFor(spec, format)[id]!;
    onFrames(
      {
        [id]: {
          ...frame,
          x: frame.x + moved.x - single.x,
          y: frame.y + moved.y - single.y,
        },
      },
      true,
    );
  }

  const textSelected =
    selected.length === 1 &&
    spec.nodes.find((node) => node.id === selected[0])?.type === "text";

  return (
    <div
      role="application"
      aria-label="Canvas. Click to select, drag to move, double-click text to type, arrow keys to nudge."
      tabIndex={0}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      onDoubleClick={(event) => {
        // Pointer capture makes the stage the event target, so find the text under the pointer.
        const hit = document
          .elementsFromPoint(event.clientX, event.clientY)
          .find(
            (element) => element instanceof HTMLElement && element.dataset.node,
          );
        const id = hit instanceof HTMLElement ? hit.dataset.node : undefined;
        if (id) onEditStart(id);
      }}
      onKeyDown={onKeyDown}
      className="editor-stage design-card rounded-control relative mx-auto touch-none select-none focus-visible:outline-none"
      style={{
        width: `min(100%, calc(70vh * ${format.width / format.height}))`,
      }}
    >
      <PostCanvas
        ref={canvasRef}
        spec={spec}
        copy={copy}
        brand={brand}
        language={language}
        width={format.width}
        height={format.height}
        formatId={format.id}
        editingId={editingId}
        onEditDone={onEditDone}
      />
      <EditorOverlay
        rects={rects}
        selected={editingId ? [] : selected}
        width={format.width}
        height={format.height}
        guides={guides}
        gaps={gaps}
        textSelected={textSelected}
        onHandleDown={onHandleDown}
        onGapSet={setGap}
      />
    </div>
  );
}

// New frame for a resize handle. Text scales its font from the corners and keeps growing down.
function resized(
  state: Extract<Drag, { kind: "resize" }>,
  dx: number,
  dy: number,
  keepRatio: boolean,
): Frame {
  const { frame, handle } = state;
  const west = handle.includes("w");
  const east = handle.includes("e");
  const north = handle.startsWith("n");
  const south = handle.startsWith("s");
  if (state.text) {
    const corner = (north || south) && (west || east);
    const width = Math.max(MIN_SIZE, frame.w + (west ? -dx : dx));
    if (!corner)
      return {
        ...frame,
        w: width,
        x: west ? frame.x + frame.w - width : frame.x,
      };
    const ratio = width / frame.w;
    return {
      ...frame,
      w: width,
      x: west ? frame.x + frame.w - width : frame.x,
      y: north ? frame.y + state.rect.h * (1 - ratio) : frame.y,
      h: frame.h * ratio,
      size: (frame.size ?? 16) * ratio,
    };
  }
  let w = Math.max(MIN_SIZE, frame.w + (west ? -dx : east ? dx : 0));
  let h = Math.max(MIN_SIZE, frame.h + (north ? -dy : south ? dy : 0));
  if (keepRatio && (west || east) && (north || south)) {
    const ratio = Math.max(w / frame.w, h / frame.h);
    w = frame.w * ratio;
    h = frame.h * ratio;
  }
  return {
    ...frame,
    w,
    h,
    x: west ? frame.x + frame.w - w : frame.x,
    y: north ? frame.y + frame.h - h : frame.y,
  };
}
