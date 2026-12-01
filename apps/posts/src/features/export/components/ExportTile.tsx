import type { CopyInput } from "~/features/copies/copy";
import type { DesignSpec } from "~/features/designs/spec";
import type { Format } from "~/features/export/formats";
import type { Language } from "~/features/languages/language";
import { Button } from "@soroi/ui";
import { Download } from "lucide-react";
import { PostCanvas } from "~/features/designs/components/PostCanvas";
import { sizeState } from "~/features/designs/layout";

// The preview fits a 220px tall box, whatever the shape.
const BOX = 220;

export function ExportTile({
  spec,
  copy,
  brand,
  language,
  format,
  busy,
  disabled,
  onDownload,
}: {
  spec: DesignSpec;
  copy: CopyInput | null;
  brand: string;
  language: Language | null;
  format: Format;
  busy: boolean;
  disabled: boolean;
  onDownload: () => void;
}) {
  return (
    <div className="rounded-panel border-line bg-surface flex h-full flex-col gap-3 border p-4">
      <div
        className="bg-raised/60 rounded-control flex items-center justify-center p-3"
        style={{ height: BOX + 24 }}
      >
        <div
          className="design-card"
          style={{
            width: `min(100%, ${(BOX * format.width) / format.height}px)`,
          }}
        >
          <PostCanvas
            spec={spec}
            copy={copy}
            brand={brand}
            language={language}
            width={format.width}
            height={format.height}
            formatId={format.id}
          />
        </div>
      </div>
      <div className="flex items-center justify-between gap-2">
        <div className="flex flex-col">
          <span className="text-sm font-medium">{format.name}</span>
          <span className="text-fg-subtle text-caption tabular-nums">
            {format.width} × {format.height}
            {sizeState(spec, format.id) === "auto"
              ? " · laid out automatically"
              : ""}
          </span>
        </div>
        <Button
          size="sm"
          variant="secondary"
          loading={busy}
          disabled={disabled}
          onClick={onDownload}
        >
          <Download />
          PNG
        </Button>
      </div>
    </div>
  );
}
