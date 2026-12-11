import type { RemoteCursor } from "~/features/live/use-live-board";
import type { ScreenSummary } from "~/features/prototypes/prototypes";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { layoutBoard } from "~/features/board/board-layout";
import { BoardScreenFrame } from "~/features/board/components/BoardScreenFrame";
import { RemoteCursorMark } from "~/features/board/components/RemoteCursorMark";
import { ZoomControls } from "~/features/board/components/ZoomControls";
import { useCamera } from "~/features/board/use-camera";
import { frameKey, frameUrl } from "~/features/frames/frames";
import { cn } from "~/ui/class-names";

type Screen = Omit<ScreenSummary, "updatedAt">;

// A click that moves less than this is a click, not a pan.
const CLICK_SLOP = 4;

// The Figma-like board: every screen side by side, pan and zoom, other people's cursors.
export function BoardCanvas({
  board,
  share,
  cursors,
  onCursor,
  onOpen,
}: {
  board: { componentsVersion: number; screens: Screen[] };
  share: string | null;
  cursors: RemoteCursor[];
  onCursor: (x: number | null, y: number | null) => void;
  onOpen: (screenId: string) => void;
}) {
  const [viewport, setViewport] = useState<HTMLDivElement | null>(null);
  const { camera, panBy, zoomCenter, setZoom, fit } = useCamera(viewport);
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
    const onKey = (event: KeyboardEvent) => {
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
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [
    fitAll,
    fitScreen,
    layout.screens,
    onOpen,
    selected,
    setZoom,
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
  const toScreen = (x: number, y: number) => ({
    left: x * zoom + (camera?.x ?? 0),
    top: y * zoom + (camera?.y ?? 0),
  });
  const grid = 24 * zoom;

  return (
    <div
      ref={setViewport}
      className={cn(
        "bg-board relative min-h-0 flex-1 touch-none overflow-hidden select-none",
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
        className={cn(
          "absolute top-0 left-0 origin-top-left",
          !camera && "invisible",
        )}
        style={{
          transform: camera
            ? `translate(${camera.x}px, ${camera.y}px) scale(${camera.zoom})`
            : undefined,
        }}
      >
        {layout.screens.map((placed) => {
          const screen = byId.get(placed.id)!;
          return (
            <BoardScreenFrame
              key={placed.id}
              id={placed.id}
              src={frameUrl(screen.id, frameKey(screen, board), share)}
              title={screen.name}
              x={placed.x}
              y={placed.y}
              width={placed.width}
              height={placed.height}
              onHeight={onHeight}
            />
          );
        })}
      </div>

      {camera ? (
        <div className="pointer-events-none absolute inset-0">
          {layout.sections.map((section) => {
            const at = toScreen(section.x, section.y);
            return (
              <h2
                key={section.name}
                className="text-fg absolute text-sm font-semibold whitespace-nowrap"
                style={{ left: at.left, top: at.top - 56 }}
              >
                {section.name}
              </h2>
            );
          })}
          {layout.screens.map((placed) => {
            const screen = byId.get(placed.id)!;
            const at = toScreen(placed.x, placed.y);
            const active = selected === placed.id;
            return (
              <p
                key={placed.id}
                className={cn(
                  "text-caption absolute truncate rounded-md px-1.5 py-0.5",
                  active ? "bg-select text-white" : "text-fg-muted",
                )}
                style={{
                  left: at.left - 6,
                  top: at.top - 26,
                  maxWidth: Math.max(48, placed.width * zoom + 12),
                }}
              >
                {screen.name}
                {zoom > 0.3 ? (
                  <span className={active ? "text-white/70" : "text-fg-subtle"}>
                    {" "}
                    {screen.width}
                  </span>
                ) : null}
              </p>
            );
          })}
          {cursors.map((cursor) =>
            cursor.x === null || cursor.y === null ? null : (
              <RemoteCursorMark
                key={cursor.session}
                name={cursor.name}
                hue={cursor.hue}
                {...toScreen(cursor.x, cursor.y)}
              />
            ),
          )}
        </div>
      ) : null}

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
