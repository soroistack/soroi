import type { CopyInput } from "~/features/copies/copy";
import type { DesignNode, Frame } from "~/features/designs/spec";
import type { Language } from "~/features/languages/language";
import { Button, TextField } from "@soroi/ui";
import { ArrowDownToLine, ArrowUpToLine, Copy, Trash2 } from "lucide-react";
import { NumberField } from "~/features/designs/components/NumberField";
import { ShapeProps } from "~/features/designs/components/ShapeProps";
import { TextProps } from "~/features/designs/components/TextProps";

// Settings of one selected element. Position and size are for the size being edited.
export function NodePanel({
  node,
  frame,
  sizeName,
  copy,
  brand,
  language,
  palette,
  onNode,
  onFrame,
  onText,
  onLayer,
  onDuplicate,
  onDelete,
}: {
  node: DesignNode;
  frame: Frame;
  sizeName: string;
  copy: CopyInput | null;
  brand: string;
  language: Language | null;
  palette: string[];
  onNode: (patch: Partial<DesignNode>) => void;
  onFrame: (frame: Frame) => void;
  onText: (text: string) => void;
  onLayer: (step: 1 | -1) => void;
  onDuplicate: () => void;
  onDelete: () => void;
}) {
  return (
    <div className="flex flex-col gap-5">
      <TextField
        label="Name"
        key={node.id}
        defaultValue={node.name}
        maxLength={40}
        onBlur={(event) => {
          if (event.target.value !== node.name)
            onNode({ name: event.target.value });
        }}
      />
      <div className="flex flex-col gap-2">
        <span className="text-sm font-medium">
          Position and size
          <span className="text-fg-subtle text-caption font-normal">
            {" "}
            · {sizeName}
          </span>
        </span>
        <div className="grid grid-cols-4 gap-2">
          <NumberField
            label="X"
            value={frame.x}
            onChange={(x) => onFrame({ ...frame, x })}
          />
          <NumberField
            label="Y"
            value={frame.y}
            onChange={(y) => onFrame({ ...frame, y })}
          />
          <NumberField
            label="W"
            value={frame.w}
            min={1}
            onChange={(w) => onFrame({ ...frame, w })}
          />
          {node.type === "shape" ? (
            <NumberField
              label="H"
              value={frame.h}
              min={1}
              onChange={(h) => onFrame({ ...frame, h })}
            />
          ) : null}
        </div>
      </div>
      {node.type === "text" ? (
        <TextProps
          node={node}
          size={frame.size ?? node.size}
          copy={copy}
          brand={brand}
          language={language}
          palette={palette}
          onNode={onNode}
          onSize={(size) => onFrame({ ...frame, size })}
          onText={onText}
        />
      ) : (
        <ShapeProps
          node={node}
          language={language}
          palette={palette}
          onNode={onNode}
        />
      )}
      <label className="flex flex-col gap-1.5">
        <span className="flex justify-between text-sm font-medium">
          Opacity
          <span className="text-fg-subtle tabular-nums">
            {Math.round(node.opacity * 100)}%
          </span>
        </span>
        <input
          type="range"
          min={0}
          max={1}
          step={0.05}
          value={node.opacity}
          onChange={(event) => onNode({ opacity: Number(event.target.value) })}
          className="accent-accent"
        />
      </label>
      <div className="flex flex-wrap gap-1.5">
        <Button size="sm" variant="secondary" onClick={() => onLayer(1)}>
          <ArrowUpToLine />
          Forward
        </Button>
        <Button size="sm" variant="secondary" onClick={() => onLayer(-1)}>
          <ArrowDownToLine />
          Backward
        </Button>
        <Button size="sm" variant="ghost" onClick={onDuplicate}>
          <Copy />
          Duplicate
        </Button>
        <Button size="sm" variant="ghost" onClick={onDelete}>
          <Trash2 />
          Delete
        </Button>
      </div>
    </div>
  );
}
