import type { BinaryFiles } from "@excalidraw/excalidraw/types";
import type { Slide } from "~/features/canvas/slide-svg";
import { useState } from "react";
import { cn } from "@soroi/ui";
import { Plus } from "lucide-react";
import { DropLine } from "~/features/canvas/components/DropLine";
import { SlideThumb } from "~/features/canvas/components/SlideThumb";

export function SlidesPanel({
  slides,
  files,
  active,
  onOpen,
  onAdd,
  onMove,
}: {
  slides: Slide[];
  files: BinaryFiles;
  active: string | null;
  onOpen: (frameId: string) => void;
  onAdd: () => void;
  onMove: (frameId: string, to: number) => void;
}) {
  const [dragged, setDragged] = useState<string | null>(null);
  const [target, setTarget] = useState<number | null>(null);

  return (
    <nav
      aria-label="Slides"
      className="bg-surface flex w-44 shrink-0 flex-col max-sm:hidden lg:w-52"
    >
      <ol className="flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto p-2">
        {slides.map((slide, at) => (
          <li
            key={slide.frame.id}
            draggable
            onDragStart={(event) => {
              event.dataTransfer.effectAllowed = "move";
              setDragged(slide.frame.id);
            }}
            onDragOver={(event) => {
              if (!dragged) return;
              event.preventDefault();
              const box = event.currentTarget.getBoundingClientRect();
              setTarget(event.clientY < box.top + box.height / 2 ? at : at + 1);
            }}
            onDrop={(event) => {
              event.preventDefault();
              if (dragged && target !== null) onMove(dragged, target);
              setDragged(null);
              setTarget(null);
            }}
            onDragEnd={() => {
              setDragged(null);
              setTarget(null);
            }}
            className="relative"
          >
            {target === at ? <DropLine edge="top" /> : null}
            <button
              type="button"
              onClick={() => onOpen(slide.frame.id)}
              aria-current={active === slide.frame.id ? "true" : undefined}
              title={
                slide.frame.type === "frame"
                  ? (slide.frame.name ?? undefined)
                  : undefined
              }
              className={cn(
                "group flex w-full items-start gap-2 rounded-lg p-1.5 text-left transition-colors",
                active === slide.frame.id ? "bg-raised" : "hover:bg-raised/50",
                dragged === slide.frame.id && "opacity-40",
              )}
            >
              <span className="text-fg-subtle text-caption w-4 shrink-0 pt-0.5 text-right tabular-nums">
                {at + 1}
              </span>
              <SlideThumb slide={slide} files={files} className="flex-1" />
            </button>
            {target === at + 1 && at === slides.length - 1 ? (
              <DropLine edge="bottom" />
            ) : null}
          </li>
        ))}
      </ol>
      <div className="p-2 pt-0">
        <button
          type="button"
          onClick={onAdd}
          className="text-fg-muted hover:bg-raised hover:text-fg flex w-full items-center justify-center gap-1.5 rounded-lg py-2 text-sm transition-colors"
        >
          <Plus className="size-4" />
          New slide
        </button>
      </div>
    </nav>
  );
}
