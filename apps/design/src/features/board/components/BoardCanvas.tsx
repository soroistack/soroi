import type { CSSProperties, ReactNode } from "react";
import type { RemoteCursor } from "~/features/live/use-live-board";
import type { ScreenSummary } from "~/features/prototypes/prototypes";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { layoutBoard } from "~/features/board/board-layout";
import { BoardScreenFrame } from "~/features/board/components/BoardScreenFrame";
import { BoardStage } from "~/features/board/components/BoardStage";
import { ZoomControls } from "~/features/board/components/ZoomControls";
import { useCamera } from "~/features/board/use-camera";
import { frameKey, frameUrl } from "~/features/frames/frames";
import { cn } from "~/ui/class-names";

type Screen = Pick<
  ScreenSummary,
  "id" | "name" | "section" | "width" | "height" | "version"
>;

// A click that moves less than this is a click, not a pan.
const CLICK_SLOP = 4;

// The Figma-like board: every screen side by side, pan and zoom, other people's cursors.
export function BoardCanvas({
  board,
  share,
  cursors,
  onCursor,
  onOpen,
  renderScreen,
}: {
  board: { componentsVersion: number; screens: Screen[] };
  share: string | null;
  cursors: RemoteCursor[];
  onCursor: (x: number | null, y: number | null) => void;
  onOpen: (screenId: string) => void;
  // Draws a screen without a server frame. Such a board is only a part of a page: it leaves plain
  // wheel scrolling to the page and takes keys only while it has the focus.
  renderScreen?: (screenId: string) => ReactNode;
}) {
  const embedded = renderScreen !== undefined;
  const [viewport, setViewport] = useState<HTMLDivElement | null>(null);
  const { camera, panBy, zoomCenter, setZoom, fit } = useCamera(
    viewport,
    embedded,
  );
  const [measured, setMeasured] = useState<Record<string, number>>({});
  const [selected, setSelected] = useState<string | null>(null);
  const drag = useRef<{ x: number; y: number; moved: boolean } | null>(null);
  const [panning, setPanning] = useState(false);

  const layout = useMemo(
    () => layoutBoard(board.screens, measured),
    [board.screens, measured],
  );
  const byId = useMemo(
    () => new Map(board.screens.map((screen) => [screen.id, screen])),
    [board.screens],
  );
  const names = useMemo(
    () => new Map(board.screens.map((screen) => [screen.id, screen.name])),
    [board.screens],
  );

  const onHeight = useCallback((id: string, height: number) => {
    setMeasured((current) =>
      current[id] === height ? current : { ...current, [id]: height },
    );
  }, []);

  const fitAll = useCallback(
    () => fit({ x: 0, y: 0, width: layout.width, height: layout.height }),
    [fit, layout.width, layout.height],
  );
  const fitScreen = useCallback(
    (id: string) => {
      const placed = layout.screens.find((item) => item.id === id);
      if (placed) fit(placed, 2);
    },
    [fit, layout.screens],
  );

  // The first view shows the whole board. Later pushes keep the person's view.
  const fitted = useRef(false);
  useEffect(() => {
    if (fitted.current || !viewport || viewport.clientWidth === 0) return;
    fitted.current = true;
    fitAll();
  }, [viewport, fitAll]);

  useEffect(() => {
    const keys = embedded ? viewport : window;
    if (!keys) return;
    const onKey = (event: Event) => {
      if (!(event instanceof KeyboardEvent)) return;
      const target = event.target as HTMLElement | null;
      if (target?.closest("input, textarea, [contenteditable]")) return;
      if (event.shiftKey && event.code === "Digit1") fitAll();
      else if (event.shiftKey && event.code === "Digit0") setZoom(1);
      else if (event.shiftKey && event.code === "Digit2" && selected)
        fitScreen(selected);
      else if (event.key === "+" || event.key === "=") zoomCenter(1.25);
      else if (event.key === "-") zoomCenter(0.8);
      else if (event.key === "Escape") setSelected(null);
      else if (event.key === "Enter" && selected) onOpen(selected);
      else if (event.key === "ArrowRight" || event.key === "ArrowLeft") {
        const ids = layout.screens.map((item) => item.id);
        if (ids.length === 0) return;
        const index = selected ? ids.indexOf(selected) : -1;
        const next =
          event.key === "ArrowRight"
            ? ids[Math.min(ids.length - 1, index + 1)]!
            : ids[Math.max(0, index - 1)]!;
        setSelected(next);
        fitScreen(next);
      } else return;
      event.preventDefault();
    };
    keys.addEventListener("keydown", onKey);
    return () => keys.removeEventListener("keydown", onKey);
  }, [
    embedded,
    fitAll,
    fitScreen,
    layout.screens,
    onOpen,
    selected,
    setZoom,
    viewport,
    zoomCenter,
  ]);

  function boardPoint(event: { clientX: number; clientY: number }) {
    if (!viewport || !camera) return null;
    const rect = viewport.getBoundingClientRect();
    return {
      x: (event.clientX - rect.left - camera.x) / camera.zoom,
      y: (event.clientY - rect.top - camera.y) / camera.zoom,
    };
  }

  function screenAt(point: { x: number; y: number } | null) {
    if (!point) return null;
    return (
      layout.screens.find(
        (item) =>
          point.x >= item.x &&
          point.x <= item.x + item.width &&
          point.y >= item.y &&
          point.y <= item.y + item.height,
      )?.id ?? null
    );
  }

  const zoom = camera?.zoom ?? 1;
  const grid = 24 * zoom;

  return (
    <div
      ref={setViewport}
      tabIndex={embedded ? 0 : undefined}
      role={embedded ? "group" : undefined}
      aria-label={embedded ? "Board" : undefined}
      className={cn(
        "bg-board relative min-h-0 flex-1 overflow-hidden select-none",
        embedded ? "touch-pan-y -outline-offset-2" : "touch-none",
        panning ? "cursor-grabbing" : "cursor-default",
      )}
      style={{
        backgroundImage:
          zoom > 0.15
            ? "radial-gradient(circle, var(--grid-line) 1px, transparent 1px)"
            : undefined,
        backgroundSize: `${grid}px ${grid}px`,
        backgroundPosition: `${camera?.x ?? 0}px ${camera?.y ?? 0}px`,
      }}
      onPointerDown={(event) => {
        if (event.button !== 0 && event.button !== 1) return;
        if ((event.target as HTMLElement).closest("button")) return;
        event.currentTarget.setPointerCapture(event.pointerId);
        drag.current = { x: event.clientX, y: event.clientY, moved: false };
      }}
      onPointerMove={(event) => {
        const point = boardPoint(event);
        if (point) onCursor(point.x, point.y);
        const current = drag.current;
        if (!current) return;
        const dx = event.clientX - current.x;
        const dy = event.clientY - current.y;
        if (!current.moved && Math.hypot(dx, dy) < CLICK_SLOP) return;
        if (!current.moved) setPanning(true);
        current.moved = true;
        current.x = event.clientX;
        current.y = event.clientY;
        panBy(dx, dy);
      }}
      onPointerUp={(event) => {
        const current = drag.current;
        drag.current = null;
        setPanning(false);
        if (current && !current.moved) setSelected(screenAt(boardPoint(event)));
      }}
      onPointerLeave={() => onCursor(null, null)}
      onDoubleClick={(event) => {
        if ((event.target as HTMLElement).closest("button")) return;
        const id = screenAt(boardPoint(event));
        if (id) onOpen(id);
      }}
    >
      <div
        className={cn("absolute inset-0", !camera && "invisible")}
        style={
          {
            "--x": `${camera?.x ?? 0}px`,
            "--y": `${camera?.y ?? 0}px`,
            "--zoom": zoom,
          } as CSSProperties
        }
      >
        <BoardStage
          layout={layout}
          names={names}
          widths={zoom > 0.3}
          selected={selected}
          cursors={cursors}
          renderScreen={(placed) => {
            const screen = byId.get(placed.id)!;
            const { id, ...box } = placed;
            if (renderScreen)
              return (
                <div
                  key={id}
                  inert
                  className="absolute"
                  style={{
                    left: box.x,
                    top: box.y,
                    width: box.width,
                    height: box.height,
                  }}
                >
                  {renderScreen(id)}
                </div>
              );
            return (
              <BoardScreenFrame
                key={id}
                id={id}
                src={frameUrl(id, frameKey(screen, board), share)}
                title={screen.name}
                {...box}
                onHeight={onHeight}
              />
            );
          }}
        />
      </div>

      {board.screens.length === 0 ? (
        <p className="text-fg-subtle absolute inset-0 grid place-items-center text-sm">
          No screens yet. They show up here when an agent pushes the board.
        </p>
      ) : null}

      {camera ? (
        <ZoomControls
          zoom={camera.zoom}
          onZoomIn={() => zoomCenter(1.25)}
          onZoomOut={() => zoomCenter(0.8)}
          onReset={() => setZoom(1)}
          onFit={fitAll}
        />
      ) : null}
    </div>
  );
}
