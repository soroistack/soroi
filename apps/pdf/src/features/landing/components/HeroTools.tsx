import type { HeroScene } from "~/features/landing/hero-script";
import { Button } from "@soroi/ui";
import {
  ChevronDown,
  FilePlus2,
  Highlighter,
  MousePointer2,
  Pencil,
  PenLine,
  StickyNote,
  Type,
} from "lucide-react";
import { hasChanges } from "~/features/editing/edit-plan";
import { IconButton } from "~/ui/IconButton";
import { MenuItem } from "~/ui/MenuItem";

const TOOLS = [
  { tool: "select", label: "Select and fill in", icon: <MousePointer2 /> },
  { tool: "highlight", label: "Highlight", icon: <Highlighter /> },
  { tool: "ink", label: "Draw", icon: <Pencil /> },
  { tool: "text", label: "Add text", icon: <Type /> },
  { tool: "note", label: "Add a note", icon: <StickyNote /> },
] as const;

const nothing = () => undefined;

// The tools and the Save button of the editor. The film presses them.
export function HeroTools({ scene }: { scene: HeroScene }) {
  return (
    <div className="bg-surface rounded-control flex items-center justify-between gap-3 p-1.5 shadow-sm">
      <div className="bg-raised/60 rounded-control flex items-center gap-0.5 p-0.5">
        {TOOLS.map((item) => (
          <IconButton
            key={item.tool}
            label={item.label}
            pressed={scene.tool === item.tool}
            onClick={nothing}
          >
            {item.icon}
          </IconButton>
        ))}
      </div>
      <div className="relative flex shrink-0 items-center">
        <Button
          size="sm"
          variant={hasChanges(scene.plan) ? "primary" : "secondary"}
          className="rounded-r-none"
        >
          <PenLine />
          Save
        </Button>
        <span className="rounded-chip text-fg-muted bg-raised/70 flex h-8 items-center rounded-l-none px-1.5">
          <ChevronDown className="size-4" />
        </span>
        <div
          data-open={scene.menu || undefined}
          className="pdf-menu rounded-control bg-surface shadow-menu absolute top-full right-0 z-30 mt-1 min-w-44 p-1.5"
        >
          <MenuItem onClick={nothing}>
            <FilePlus2 />
            Save as a new PDF
          </MenuItem>
        </div>
      </div>
    </div>
  );
}
