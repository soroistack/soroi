import type { ViewportId } from "~/features/prototypes/prototypes";
import type { SaveStatus } from "~/features/tweak/use-option-save";
import { Link, useNavigate } from "@tanstack/react-router";
import {
  ArrowLeft,
  Copy,
  Download,
  Eye,
  Laptop,
  Monitor,
  MousePointer2,
  Redo2,
  Smartphone,
  Tablet,
  Undo2,
} from "lucide-react";
import { fileNameOf } from "~/features/prototypes/prototypes";
import { copyText, downloadHtml } from "~/features/sharing/clipboard";
import { SaveStatusLabel } from "~/features/tweak/components/SaveStatusLabel";
import { Segmented } from "~/features/tweak/components/Segmented";
import { Button } from "~/ui/Button";
import { cn } from "~/ui/class-names";

export function EditorTopBar({
  prototype,
  option,
  viewport,
  mode,
  editable,
  status,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  onSearch,
  currentHtml,
  beforeLeave,
}: {
  prototype: {
    id: string;
    title: string;
    options: { id: string; name: string }[];
  };
  option: { id: string; name: string };
  viewport: ViewportId;
  mode: "tweak" | "preview";
  editable: boolean;
  status: SaveStatus;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  onSearch: (next: { w?: ViewportId; mode?: "tweak" | "preview" }) => void;
  currentHtml: () => string;
  beforeLeave: () => Promise<void>;
}) {
  const navigate = useNavigate();

  function open(to: () => Promise<void>) {
    void beforeLeave().then(to);
  }

  return (
    <header className="bg-surface flex h-14 shrink-0 items-center gap-3 px-3">
      <Link
        to="/p/$prototypeId"
        params={{ prototypeId: prototype.id }}
        onClick={(event) => {
          event.preventDefault();
          open(() =>
            navigate({
              to: "/p/$prototypeId",
              params: { prototypeId: prototype.id },
            }),
          );
        }}
        aria-label="Back to all options"
        className="text-fg-muted hover:text-fg hover:bg-raised rounded-control inline-grid size-9 shrink-0 place-items-center"
      >
        <ArrowLeft className="size-4" />
      </Link>
      <div className="flex min-w-0 flex-col leading-tight">
        <span className="text-fg-subtle text-2xs truncate">
          {prototype.title}
        </span>
        <span className="truncate text-sm font-medium">{option.name}</span>
      </div>
      <nav
        aria-label="Options"
        className="ml-2 hidden min-w-0 items-center gap-0.5 overflow-x-auto lg:flex"
      >
        {prototype.options.map((item, index) => (
          <button
            key={item.id}
            type="button"
            title={item.name}
            aria-current={item.id === option.id ? "page" : undefined}
            onClick={() =>
              item.id !== option.id &&
              open(() =>
                navigate({
                  to: "/p/$prototypeId/o/$optionId",
                  params: { prototypeId: prototype.id, optionId: item.id },
                  search: (old) => old,
                }),
              )
            }
            className={cn(
              "text-caption rounded-chip h-7 min-w-7 cursor-pointer px-2 font-mono transition-colors",
              item.id === option.id
                ? "bg-accent text-accent-ink"
                : "text-fg-muted hover:bg-raised hover:text-fg",
            )}
          >
            {String.fromCharCode(65 + index)}
          </button>
        ))}
      </nav>

      <div className="mx-auto flex items-center gap-2">
        <div className="w-40">
          <Segmented
            label="Screen width"
            value={viewport}
            options={[
              { value: "desktop", label: "Desktop 1440", icon: <Monitor /> },
              { value: "laptop", label: "Laptop 1180", icon: <Laptop /> },
              { value: "tablet", label: "Tablet 768", icon: <Tablet /> },
              { value: "phone", label: "Phone 390", icon: <Smartphone /> },
            ]}
            onChange={(w) => onSearch({ w })}
          />
        </div>
        {editable ? (
          <div className="w-44">
            <Segmented
              label="Mode"
              value={mode}
              options={[
                {
                  value: "tweak",
                  label: "Tweak",
                  icon: (
                    <>
                      <MousePointer2 /> Tweak
                    </>
                  ),
                },
                {
                  value: "preview",
                  label: "Preview",
                  icon: (
                    <>
                      <Eye /> Preview
                    </>
                  ),
                },
              ]}
              onChange={(next) => onSearch({ mode: next })}
            />
          </div>
        ) : null}
      </div>

      {editable ? (
        <div className="flex items-center gap-1">
          <SaveStatusLabel status={status} />
          <Button
            size="icon"
            variant="ghost"
            title="Undo (Ctrl+Z)"
            disabled={!canUndo}
            onClick={onUndo}
          >
            <Undo2 />
          </Button>
          <Button
            size="icon"
            variant="ghost"
            title="Redo (Ctrl+Shift+Z)"
            disabled={!canRedo}
            onClick={onRedo}
          >
            <Redo2 />
          </Button>
        </div>
      ) : null}
      <Button
        size="sm"
        variant="ghost"
        onClick={() => copyText(currentHtml(), "HTML copied")}
      >
        <Copy />
        Copy HTML
      </Button>
      <Button
        size="icon"
        variant="ghost"
        title="Download .html"
        onClick={() =>
          downloadHtml(currentHtml(), fileNameOf(prototype.title, option.name))
        }
      >
        <Download />
      </Button>
    </header>
  );
}
