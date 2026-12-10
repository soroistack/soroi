import type { PointerEvent } from "react";
import type {
  Markup,
  PageRef,
  Point,
  Rect,
} from "~/features/editing/edit-plan";
import type { PageViewport } from "~/features/viewer/pdfjs";
import { useMemo, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  NOTE_SIZE,
  TEXT_SIZE,
  normalAngle,
  pageKey,
} from "~/features/editing/edit-plan";
import { FormLayer } from "~/features/editor/components/FormLayer";
import { MarkupShape } from "~/features/editor/components/MarkupShape";
import { NoteBubble } from "~/features/editor/components/NoteBubble";
import { TextBox } from "~/features/editor/components/TextBox";
import {
  addMarkup,
  moveMarkup,
  updateMarkup,
  useEditor,
} from "~/features/editor/editor-context";
import { PageCanvas } from "~/features/viewer/components/PageCanvas";
import { TextLayer } from "~/features/viewer/components/TextLayer";
import { viewportOf } from "~/features/viewer/pdfjs";
import { useNearViewport } from "~/features/viewer/use-near-viewport";

const SIGNATURE_WIDTH = 170;

type Drag =
  | { kind: "ink"; points: Point[] }
  | { kind: "box"; from: Point; to: Point }
  | { kind: "move"; id: string; from: Point; to: Point };

function rectOf(a: Point, b: Point): Rect {
  return [
    Math.min(a[0], b[0]),
    Math.min(a[1], b[1]),
    Math.abs(a[0] - b[0]),
    Math.abs(a[1] - b[1]),
  ];
}

function boxToPdf(
  viewport: PageViewport,
  left: number,
  top: number,
  right: number,
  bottom: number,
) {
  const a = viewport.convertToPdfPoint(left, top) as Point;
  const b = viewport.convertToPdfPoint(right, bottom) as Point;
  return rectOf(a, b);
}

// One page of the editor: the picture, the text, the form fields and the markups on top.
export function PageView({
  pageRef,
  position,
  fallbackSize,
}: {
  pageRef: PageRef;
  position: number;
  fallbackSize: { width: number; height: number };
}) {
  const editor = useEditor();
  const {
    sources,
    plan,
    change,
    tool,
    scale,
    selectedMarkup,
    setSelectedMarkup,
    editingMarkup,
    setEditingMarkup,
  } = editor;
  const source = sources[pageRef.source]!;
  const key = pageKey(pageRef.source, pageRef.index);
  const wrapper = useRef<HTMLDivElement>(null);
  const visible = useNearViewport(wrapper);
  const page = useQuery({
    queryKey: ["pdf-page", source.key, pageRef.index],
    queryFn: () => source.doc.getPage(pageRef.index + 1),
    staleTime: Infinity,
    enabled: visible,
  });
  const [drag, setDrag] = useState<Drag | null>(null);

  // A new viewport object would draw the page again, so it changes only with the page, zoom or turn.
  const viewport = useMemo(
    () => (page.data ? viewportOf(page.data, scale, pageRef.rotate) : null),
    [page.data, scale, pageRef.rotate],
  );
  const width = viewport?.width ?? fallbackSize.width * scale;
  const height = viewport?.height ?? fallbackSize.height * scale;

  const turned = page.data ? normalAngle(page.data.rotate + pageRef.rotate) : 0;
  const markups = plan.markups.filter((markup) => markup.page === key);

  function toPdf(event: { clientX: number; clientY: number }): Point {
    const box = wrapper.current!.getBoundingClientRect();
    return viewport!.convertToPdfPoint(
      event.clientX - box.left,
      event.clientY - box.top,
    ) as Point;
  }

  // The bottom-left corner that puts the top-left of a box of `height` at the point clicked.
  function anchorFor(point: Point, boxHeight: number): Point {
    const angle = (turned * Math.PI) / 180;
    return [
      point[0] + boxHeight * Math.sin(angle),
      point[1] - boxHeight * Math.cos(angle),
    ];
  }

  function onSurfaceDown(event: PointerEvent<SVGSVGElement>) {
    if (!viewport || event.button !== 0) return;
    const point = toPdf(event);
    if (tool === "select") {
      setSelectedMarkup(null);
      return;
    }
    event.preventDefault();
    if (tool === "ink") {
      event.currentTarget.setPointerCapture(event.pointerId);
      setDrag({ kind: "ink", points: [point] });
    } else if (tool === "text") {
      const id = crypto.randomUUID();
      const [x, y] = anchorFor(point, TEXT_SIZE);
      change(
        addMarkup({
          id,
          kind: "text",
          page: key,
          x,
          y,
          text: "",
          size: TEXT_SIZE,
          color: "#202124",
          rotate: turned,
        }),
      );
      setEditingMarkup(id);
      editor.placed();
    } else if (tool === "note") {
      const id = crypto.randomUUID();
      change(
        addMarkup({
          id,
          kind: "note",
          page: key,
          x: point[0],
          y: point[1] - NOTE_SIZE,
          text: "",
        }),
      );
      setSelectedMarkup(id);
      setEditingMarkup(id);
      editor.placed();
    } else if (tool === "signature" && editor.signature) {
      const boxHeight = SIGNATURE_WIDTH * editor.signature.ratio;
      const [x, y] = anchorFor(point, boxHeight);
      const id = crypto.randomUUID();
      change(
        addMarkup({
          id,
          kind: "image",
          page: key,
          x,
          y,
          width: SIGNATURE_WIDTH,
          height: boxHeight,
          png: editor.signature.png,
          rotate: turned,
        }),
      );
      setSelectedMarkup(id);
      editor.placed();
    }
  }

  function onMarkupDown(markup: Markup, event: PointerEvent<SVGElement>) {
    if (tool !== "select" || event.button !== 0) return;
    event.stopPropagation();
    event.preventDefault();
    setSelectedMarkup(markup.id);
    if (markup.kind === "note") setEditingMarkup(markup.id);
    const point = toPdf(event);
    wrapper.current?.setPointerCapture(event.pointerId);
    setDrag({ kind: "move", id: markup.id, from: point, to: point });
  }

  // In highlight mode a drag on text selects it, and a drag beside the text draws a box.
  function onWrapperDown(event: PointerEvent<HTMLDivElement>) {
    const target = event.target as HTMLElement;
    if (tool === "select" && !target.closest("[data-markup], [data-overlay]"))
      setSelectedMarkup(null);
    if (tool !== "highlight" || !viewport || event.button !== 0) return;
    if (target.closest(".textLayer span")) return;
    event.preventDefault();
    const point = toPdf(event);
    event.currentTarget.setPointerCapture(event.pointerId);
    setDrag({ kind: "box", from: point, to: point });
  }

  function onMove(event: PointerEvent<HTMLElement | SVGSVGElement>) {
    if (!drag || !viewport) return;
    const point = toPdf(event);
    if (drag.kind === "ink")
      setDrag({ ...drag, points: [...drag.points, point] });
    else setDrag({ ...drag, to: point });
  }

  function onUp() {
    if (tool === "highlight" && !drag) highlightSelection();
    if (!drag) return;
    setDrag(null);
    if (drag.kind === "ink" && drag.points.length > 0) {
      change(
        addMarkup({
          id: crypto.randomUUID(),
          kind: "ink",
          page: key,
          points: drag.points,
          color: editor.inkColor,
          width: 2,
        }),
      );
    } else if (drag.kind === "box") {
      const rect = rectOf(drag.from, drag.to);
      if (rect[2] < 2 || rect[3] < 2) return;
      change(
        addMarkup({
          id: crypto.randomUUID(),
          kind: "highlight",
          page: key,
          rects: [rect],
          color: editor.highlightColor,
        }),
      );
    } else if (drag.kind === "move") {
      const dx = drag.to[0] - drag.from[0];
      const dy = drag.to[1] - drag.from[1];
      if (Math.hypot(dx, dy) < 0.5) return;
      change(updateMarkup(drag.id, (markup) => moveMarkup(markup, dx, dy)));
    }
  }

  // Turns the text people selected on this page into a highlight.
  function highlightSelection() {
    const selection = window.getSelection();
    if (!selection || selection.isCollapsed || !viewport || !wrapper.current)
      return;
    const box = wrapper.current.getBoundingClientRect();
    const rects: Rect[] = [];
    for (let at = 0; at < selection.rangeCount; at += 1) {
      for (const part of selection.getRangeAt(at).getClientRects()) {
        if (part.width < 1 || part.height < 1) continue;
        if (part.right < box.left || part.left > box.right) continue;
        if (part.bottom < box.top || part.top > box.bottom) continue;
        rects.push(
          boxToPdf(
            viewport,
            part.left - box.left,
            part.top - box.top,
            part.right - box.left,
            part.bottom - box.top,
          ),
        );
      }
    }
    selection.removeAllRanges();
    if (rects.length === 0) return;
    change(
      addMarkup({
        id: crypto.randomUUID(),
        kind: "highlight",
        page: key,
        rects,
        color: editor.highlightColor,
      }),
    );
  }

  const moving = drag?.kind === "move" ? drag : null;
  const hits = editor.searchHits.filter((hit) => hit.page === key);
  const drawing =
    tool === "ink" ||
    tool === "text" ||
    tool === "note" ||
    tool === "signature";

  return (
    <div
      ref={wrapper}
      data-position={position}
      onPointerDown={onWrapperDown}
      onPointerMove={onMove}
      onPointerUp={onUp}
      className="pdf-page relative mx-auto shrink-0 bg-white shadow-md select-none"
      style={{
        width,
        height,
        ["--total-scale-factor" as string]: scale,
        ["--scale-round-x" as string]: "1px",
        ["--scale-round-y" as string]: "1px",
      }}
    >
      {page.data && viewport ? (
        <>
          <PageCanvas page={page.data} viewport={viewport} visible={visible} />
          <TextLayer
            page={page.data}
            viewport={viewport}
            visible={visible}
            active={tool === "select" || tool === "highlight"}
          />
          <svg
            className="absolute inset-0 size-full overflow-visible"
            data-tool={tool}
            style={{ pointerEvents: drawing ? "auto" : "none" }}
            onPointerDown={onSurfaceDown}
          >
            <g transform={`matrix(${viewport.transform.join(" ")})`}>
              {hits.map((hit) => (
                <g
                  key={hit.position}
                  data-hit={hit.position}
                  fill={
                    hit.position === editor.activeHit ? "#ff7a00" : "#ffb347"
                  }
                  opacity={hit.position === editor.activeHit ? 0.5 : 0.35}
                >
                  {hit.rects.map(([x, y, w, h], at) => (
                    <rect key={at} x={x} y={y} width={w} height={h} />
                  ))}
                </g>
              ))}
              {markups.map((markup) => (
                <MarkupShape
                  key={markup.id}
                  markup={
                    moving?.id === markup.id
                      ? moveMarkup(
                          markup,
                          moving.to[0] - moving.from[0],
                          moving.to[1] - moving.from[1],
                        )
                      : markup
                  }
                  selected={markup.id === selectedMarkup}
                  onPointerDown={(event) => onMarkupDown(markup, event)}
                  onDoubleClick={() =>
                    markup.kind === "text"
                      ? setEditingMarkup(markup.id)
                      : undefined
                  }
                />
              ))}
              {drag?.kind === "ink" ? (
                <polyline
                  points={drag.points.map((point) => point.join(",")).join(" ")}
                  fill="none"
                  stroke={editor.inkColor}
                  strokeWidth={2}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              ) : null}
              {drag?.kind === "box" ? (
                <rect
                  x={rectOf(drag.from, drag.to)[0]}
                  y={rectOf(drag.from, drag.to)[1]}
                  width={rectOf(drag.from, drag.to)[2]}
                  height={rectOf(drag.from, drag.to)[3]}
                  fill={editor.highlightColor}
                  opacity={0.4}
                />
              ) : null}
            </g>
          </svg>
          <FormLayer
            page={page.data}
            cacheKey={`${source.key}:${pageRef.index}`}
            viewport={viewport}
            visible={visible}
          />
          {markups.map((markup) =>
            markup.kind === "text" && markup.id === editingMarkup ? (
              <TextBox key={markup.id} markup={markup} viewport={viewport} />
            ) : markup.kind === "note" && markup.id === selectedMarkup ? (
              <NoteBubble
                key={markup.id}
                markup={markup}
                viewport={viewport}
                editing={markup.id === editingMarkup}
              />
            ) : null,
          )}
        </>
      ) : null}
      <span className="text-caption text-fg-subtle absolute -bottom-6 left-1/2 -translate-x-1/2 tabular-nums">
        {position + 1}
      </span>
    </div>
  );
}
