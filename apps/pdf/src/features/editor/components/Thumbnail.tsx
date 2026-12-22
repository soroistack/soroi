import type { DragEvent, MouseEvent } from "react";
import type { PageRef } from "~/features/editing/edit-plan";
import type { Source } from "~/features/editor/editor-context";
import { useEffect, useMemo, useRef } from "react";
import { cn } from "@soroi/ui";
import { useQuery } from "@tanstack/react-query";
import { PageCanvas } from "~/features/viewer/components/PageCanvas";
import { viewportOf } from "~/features/viewer/pdfjs";
import { useNearViewport } from "~/features/viewer/use-near-viewport";

const WIDTH = 112;

// A small picture of a page in the side rail. Click opens it, ⌘-click and Shift-click select.
export function Thumbnail({
  source,
  pageRef,
  position,
  current,
  selected,
  dropBefore,
  onClick,
  onDragStart,
  onDragOver,
  onDrop,
}: {
  source: Source;
  pageRef: PageRef;
  position: number;
  current: boolean;
  selected: boolean;
  dropBefore: boolean;
  onClick: (event: MouseEvent) => void;
  onDragStart: (event: DragEvent) => void;
  onDragOver: (event: DragEvent) => void;
  onDrop: (event: DragEvent) => void;
}) {
  const box = useRef<HTMLButtonElement>(null);
  const visible = useNearViewport(box, 400);

  // The rail follows the page in view.
  useEffect(() => {
    if (current) box.current?.scrollIntoView({ block: "nearest" });
  }, [current]);
  const page = useQuery({
    queryKey: ["pdf-page", source.key, pageRef.index],
    queryFn: () => source.doc.getPage(pageRef.index + 1),
    staleTime: Infinity,
    enabled: visible,
  });
  const viewport = useMemo(() => {
    if (!page.data) return null;
    const width = viewportOf(page.data, 1, pageRef.rotate).width;
    return viewportOf(page.data, WIDTH / width, pageRef.rotate);
  }, [page.data, pageRef.rotate]);

  return (
    <button
      ref={box}
      type="button"
      draggable
      onClick={onClick}
      onDragStart={onDragStart}
      onDragOver={onDragOver}
      onDrop={onDrop}
      aria-label={`Page ${position + 1}`}
      aria-pressed={selected}
      className={cn(
        "rounded-control relative flex w-full cursor-pointer flex-col items-center gap-1.5 p-2 transition-colors",
        selected
          ? "bg-accent/25"
          : current
            ? "bg-raised"
            : "hover:bg-raised/60",
        dropBefore &&
          "before:bg-accent before:absolute before:inset-x-2 before:-top-1 before:h-0.5 before:rounded-full",
      )}
    >
      <span
        className="relative block bg-white shadow-sm"
        style={{ width: WIDTH, height: viewport?.height ?? WIDTH * 1.41 }}
      >
        {page.data && viewport ? (
          <PageCanvas page={page.data} viewport={viewport} visible={visible} />
        ) : null}
      </span>
      <span className="text-caption text-fg-muted tabular-nums">
        {position + 1}
        {pageRef.source !== "base" ? ` · ${source.name}` : ""}
      </span>
    </button>
  );
}
