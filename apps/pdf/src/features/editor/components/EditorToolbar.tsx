import type { ReactNode } from "react";
import type { Tool } from "~/features/editor/editor-context";
import { useState } from "react";
import { Button, cn } from "@soroi/ui";
import { Link } from "@tanstack/react-router";
import {
  ArrowLeft,
  ChevronDown,
  Download,
  FilePlus2,
  Highlighter,
  MousePointer2,
  PenLine,
  Pencil,
  Printer,
  Redo2,
  RotateCcw,
  RotateCw,
  Scissors,
  Search,
  Signature,
  StickyNote,
  Trash2,
  Type,
  Undo2,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { HIGHLIGHT_COLORS, INK_COLORS } from "~/features/editing/edit-plan";
import { useEditor } from "~/features/editor/editor-context";
import { IconButton } from "~/ui/IconButton";
import { MenuItem } from "~/ui/MenuItem";
import { Popover } from "~/ui/Popover";

const TOOLS: { tool: Tool; label: string; icon: ReactNode; keys: string }[] = [
  {
    tool: "select",
    label: "Select and fill in",
    icon: <MousePointer2 />,
    keys: "V",
  },
  { tool: "highlight", label: "Highlight", icon: <Highlighter />, keys: "H" },
  { tool: "ink", label: "Draw", icon: <Pencil />, keys: "D" },
  { tool: "text", label: "Add text", icon: <Type />, keys: "T" },
  { tool: "note", label: "Add a note", icon: <StickyNote />, keys: "N" },
];

export type ToolbarActions = {
  onTool: (tool: Tool) => void;
  onSendToSign: () => void;
  onHighlightColor: (color: string) => void;
  onInkColor: (color: string) => void;
  onUndo: () => void;
  onRedo: () => void;
  canUndo: boolean;
  canRedo: boolean;
  onZoom: (by: number) => void;
  onFit: () => void;
  fit: boolean;
  page: number;
  pageCount: number;
  onJump: (position: number) => void;
  pagesLabel: string;
  onRotate: (by: number) => void;
  onDeletePages: () => void;
  canDeletePages: boolean;
  onSplit: () => void;
  onAddPages: () => void;
  onSearch: () => void;
  searchOpen: boolean;
  onPrint: () => void;
  onDownload: () => void;
  onSave: () => void;
  onSaveAs: () => void;
  dirty: boolean;
  busy: boolean;
};

// The editor's toolbar: tools, page actions, zoom, search and saving.
export function EditorToolbar({
  name,
  actions: a,
}: {
  name: string;
  actions: ToolbarActions;
}) {
  const { tool, highlightColor, inkColor, scale } = useEditor();
  const [pageText, setPageText] = useState<string | null>(null);
  const colors =
    tool === "highlight"
      ? HIGHLIGHT_COLORS
      : tool === "ink"
        ? INK_COLORS
        : null;
  const color = tool === "highlight" ? highlightColor : inkColor;

  return (
    <div className="bg-surface flex shrink-0 items-center gap-1 overflow-x-auto px-2 py-1.5">
      <Link
        to="/"
        aria-label="All PDFs"
        title="All PDFs"
        className="rounded-chip text-fg-muted hover:bg-raised hover:text-fg flex size-8 shrink-0 items-center justify-center [&_svg]:size-4"
      >
        <ArrowLeft />
      </Link>
      <h1
        className="mr-2 max-w-56 min-w-0 shrink truncate text-sm font-medium"
        title={name}
      >
        {name}
        {a.dirty ? (
          <span className="text-accent ml-1" aria-label="Unsaved changes">
            •
          </span>
        ) : null}
      </h1>

      <div className="bg-raised/60 rounded-control flex items-center gap-0.5 p-0.5">
        {TOOLS.map((item) => (
          <IconButton
            key={item.tool}
            label={`${item.label} (${item.keys})`}
            pressed={tool === item.tool}
            onClick={() => a.onTool(item.tool)}
          >
            {item.icon}
          </IconButton>
        ))}
      </div>
      {colors ? (
        <div
          className="flex items-center gap-1 px-1"
          role="radiogroup"
          aria-label="Colour"
        >
          {colors.map((value) => (
            <button
              key={value}
              type="button"
              role="radio"
              aria-checked={value === color}
              aria-label={value}
              onClick={() =>
                tool === "highlight"
                  ? a.onHighlightColor(value)
                  : a.onInkColor(value)
              }
              className={cn(
                "size-5 shrink-0 cursor-pointer rounded-full",
                value === color &&
                  "ring-fg ring-offset-surface ring-2 ring-offset-1",
              )}
              style={{ background: value }}
            />
          ))}
        </div>
      ) : null}

      <span className="bg-line mx-1 h-5 w-px shrink-0" />
      <IconButton label="Undo (⌘Z)" onClick={a.onUndo} disabled={!a.canUndo}>
        <Undo2 />
      </IconButton>
      <IconButton label="Redo (⇧⌘Z)" onClick={a.onRedo} disabled={!a.canRedo}>
        <Redo2 />
      </IconButton>

      <span className="bg-line mx-1 h-5 w-px shrink-0" />
      <IconButton
        label={`Rotate ${a.pagesLabel} left`}
        onClick={() => a.onRotate(-90)}
      >
        <RotateCcw />
      </IconButton>
      <IconButton
        label={`Rotate ${a.pagesLabel} right`}
        onClick={() => a.onRotate(90)}
      >
        <RotateCw />
      </IconButton>
      <IconButton
        label={`Delete ${a.pagesLabel}`}
        onClick={a.onDeletePages}
        disabled={!a.canDeletePages}
      >
        <Trash2 />
      </IconButton>
      <IconButton
        label={`Split ${a.pagesLabel} out into a new PDF`}
        onClick={a.onSplit}
        disabled={a.busy}
      >
        <Scissors />
      </IconButton>
      <IconButton label="Add pages from another PDF" onClick={a.onAddPages}>
        <FilePlus2 />
      </IconButton>

      <span className="bg-line mx-1 h-5 w-px shrink-0" />
      <form
        className="flex shrink-0 items-center gap-1 text-sm"
        onSubmit={(event) => {
          event.preventDefault();
          const value = Number(pageText);
          if (Number.isInteger(value) && value >= 1 && value <= a.pageCount)
            a.onJump(value - 1);
          setPageText(null);
        }}
      >
        <input
          value={pageText ?? String(a.page + 1)}
          onChange={(event) => setPageText(event.target.value)}
          onFocus={(event) => event.target.select()}
          onBlur={() => setPageText(null)}
          onKeyDown={(event) => event.stopPropagation()}
          inputMode="numeric"
          aria-label="Page number"
          className="bg-raised rounded-chip h-7 w-10 text-center tabular-nums outline-none"
        />
        <span className="text-fg-subtle tabular-nums">/ {a.pageCount}</span>
      </form>
      <IconButton label="Zoom out (⌘-)" onClick={() => a.onZoom(-1)}>
        <ZoomOut />
      </IconButton>
      <button
        type="button"
        onClick={a.onFit}
        title="Fit to width"
        aria-pressed={a.fit}
        className={cn(
          "rounded-chip h-8 shrink-0 cursor-pointer px-2 text-sm tabular-nums transition-colors",
          a.fit ? "bg-raised text-fg" : "text-fg-muted hover:bg-raised",
        )}
      >
        {a.fit ? "Fit width" : `${Math.round(scale * 100)}%`}
      </button>
      <IconButton label="Zoom in (⌘+)" onClick={() => a.onZoom(1)}>
        <ZoomIn />
      </IconButton>

      <span className="ml-auto" />
      <IconButton label="Find (⌘F)" onClick={a.onSearch} pressed={a.searchOpen}>
        <Search />
      </IconButton>
      <IconButton label="Print (⌘P)" onClick={a.onPrint} disabled={a.busy}>
        <Printer />
      </IconButton>
      <IconButton label="Download" onClick={a.onDownload} disabled={a.busy}>
        <Download />
      </IconButton>
      <IconButton
        label="Send to Sign: collect signatures with Smart-ID or e-mail"
        onClick={a.onSendToSign}
        disabled={a.busy}
      >
        <Signature />
      </IconButton>
      <div className="flex shrink-0 items-center">
        <Button
          size="sm"
          variant={a.dirty ? "primary" : "secondary"}
          onClick={a.onSave}
          disabled={a.busy || !a.dirty}
          className="rounded-r-none"
        >
          <PenLine />
          {a.busy ? "Saving…" : "Save"}
        </Button>
        <Popover
          label="More ways to save"
          align="end"
          trigger={<ChevronDown />}
          disabled={a.busy}
          triggerClassName="h-8 rounded-l-none bg-raised/70"
        >
          {(close) => (
            <MenuItem
              onClick={() => {
                close();
                a.onSaveAs();
              }}
            >
              <FilePlus2 />
              Save as a new PDF
            </MenuItem>
          )}
        </Popover>
      </div>
    </div>
  );
}
