import type { PageRef } from "~/features/editing/edit-plan";
import { useState } from "react";
import { cn } from "@soroi/ui";
import { Redo2, RotateCcw, RotateCw, Trash2, Undo2 } from "lucide-react";
import { movePages, normalAngle } from "~/features/editing/edit-plan";
import { useEditHistory } from "~/features/editor/use-edit-history";
import { leasePages } from "~/features/landing/lease";
import list from "~/features/landing/pages/list.webp";
import { IconButton } from "~/ui/IconButton";

const [first, second, ...rest] = leasePages;
// The pages as they came from the scanner: one on its side, and one that is no part of the lease.
const SCANS = [first, second, list, ...rest];
const SIDEWAYS = 1;
const LIST = 2;

const turnOf = (page: PageRef) =>
  normalAngle(page.rotate + (page.index === SIDEWAYS ? 90 : 0));

// The page actions of the editor on a badly scanned lease.
export function PagesDemo() {
  const { plan, change, undo, redo, canUndo, canRedo } = useEditHistory(
    SCANS.length,
  );
  const { pages } = plan;
  const [picked, setPicked] = useState(SIDEWAYS);
  const [dragged, setDragged] = useState<number | null>(null);
  const [dropAt, setDropAt] = useState<number | null>(null);
  const selected = Math.min(picked, pages.length - 1);
  const upright = pages.every((page) => turnOf(page) === 0);
  const kept = pages.filter((page) => page.index !== LIST);
  const sorted = kept.every(
    (page, at) => at === 0 || page.index > kept[at - 1]!.index,
  );
  const wrong = [
    !upright && "Not every page is upright.",
    kept.length < pages.length && "One is a shopping list.",
    kept.length < leasePages.length && "Part of the lease is gone.",
    !sorted && "The order is off.",
  ].filter(Boolean);
  const done = wrong.length === 0;

  function rotate(by: number) {
    change((value) => ({
      ...value,
      pages: value.pages.map((page, at) =>
        at === selected
          ? { ...page, rotate: normalAngle(page.rotate + by) }
          : page,
      ),
    }));
  }

  function drop() {
    if (dragged !== null && dropAt !== null) {
      change((value) => movePages(value, [dragged], dropAt));
      setPicked(dropAt > dragged ? dropAt - 1 : dropAt);
    }
    setDragged(null);
    setDropAt(null);
  }

  return (
    <div className="pdf-well rounded-panel flex flex-col gap-3 p-3 sm:p-5">
      <div className="flex items-center gap-1">
        <IconButton
          label={`Rotate page ${selected + 1} left`}
          onClick={() => rotate(-90)}
        >
          <RotateCcw />
        </IconButton>
        <IconButton
          label={`Rotate page ${selected + 1} right`}
          onClick={() => rotate(90)}
        >
          <RotateCw />
        </IconButton>
        <IconButton
          label={`Delete page ${selected + 1}`}
          disabled={pages.length === 1}
          onClick={() =>
            change((value) => ({
              ...value,
              pages: value.pages.filter((_, at) => at !== selected),
            }))
          }
        >
          <Trash2 />
        </IconButton>
        <span className="ml-auto" />
        <IconButton label="Undo" onClick={undo} disabled={!canUndo}>
          <Undo2 />
        </IconButton>
        <IconButton label="Redo" onClick={redo} disabled={!canRedo}>
          <Redo2 />
        </IconButton>
      </div>
      <div
        className="pdf-pages"
        onDragOver={(event) => event.preventDefault()}
        onDrop={(event) => {
          event.preventDefault();
          drop();
        }}
      >
        {pages.map((page, at) => (
          <button
            key={page.index}
            type="button"
            draggable
            aria-label={`Page ${at + 1}`}
            aria-pressed={at === selected}
            onClick={() => setPicked(at)}
            onDragStart={(event) => {
              event.dataTransfer.effectAllowed = "move";
              setDragged(at);
              setPicked(at);
            }}
            onDragOver={(event) => {
              event.preventDefault();
              const box = event.currentTarget.getBoundingClientRect();
              setDropAt(event.clientX < box.left + box.width / 2 ? at : at + 1);
            }}
            onDragEnd={() => {
              setDragged(null);
              setDropAt(null);
            }}
            className={cn(
              "pdf-thumb rounded-control text-caption text-fg-muted relative flex cursor-pointer flex-col items-center gap-1.5 p-2 tabular-nums transition-colors duration-150",
              at === selected ? "bg-accent/25" : "hover:bg-raised/60",
              dragged !== null && dropAt === at && "pdf-drop-before",
              dragged !== null &&
                dropAt === at + 1 &&
                at === pages.length - 1 &&
                "pdf-drop-after",
            )}
          >
            <span className="pdf-thumb-frame">
              <img
                src={SCANS[page.index]}
                alt=""
                width={595}
                height={842}
                loading="lazy"
                draggable={false}
                data-turned={turnOf(page) % 180 === 90 || undefined}
                style={{ rotate: `${turnOf(page)}deg` }}
              />
            </span>
            {at + 1}
          </button>
        ))}
      </div>
      <p aria-live="polite" className="text-fg-muted min-h-6 px-1 text-sm">
        {done
          ? "All five pages, in order and upright."
          : `${pages.length} ${pages.length === 1 ? "page" : "pages"}. ${wrong.join(" ")}`}
      </p>
    </div>
  );
}
