import type { CSSProperties, Ref } from "react";
import type { CopyInput } from "~/features/copies/copy";
import type { DesignSpec } from "~/features/designs/spec";
import type { Language } from "~/features/languages/language";
import { textFor } from "~/features/designs/bind";
import { ShapeNodeView } from "~/features/designs/components/ShapeNodeView";
import { TextNodeView } from "~/features/designs/components/TextNodeView";
import { framesFor } from "~/features/designs/layout";
import { resolveColor } from "~/features/designs/tokens";
import { formatById, formatFor } from "~/features/export/formats";

// Draws a design at one size. `exact` renders at the real pixel size for export; without it the
// canvas fills its parent's width. Everything inside uses container units of this canvas.
export function PostCanvas({
  spec,
  copy,
  brand,
  language = null,
  width,
  height,
  formatId,
  exact = false,
  editingId = null,
  onEditDone,
  ref,
}: {
  spec: DesignSpec;
  copy: CopyInput | null;
  brand: string;
  language?: Language | null;
  width: number;
  height: number;
  // Picks the size's own layout. Without it the size is found by its pixels.
  formatId?: string;
  exact?: boolean;
  // The text element being typed into on the canvas, in the editor.
  editingId?: string | null;
  onEditDone?: (id: string, text: string) => void;
  ref?: Ref<HTMLDivElement>;
}) {
  const id = formatId ?? formatFor(width, height);
  const frames = framesFor(spec, { id, width, height });
  const base = formatById(spec.base);
  // Corners and outlines are in main-size pixels. They shrink with the layout, like text sizes.
  const scale = Math.min(width / base.width, height / base.height);
  const root: CSSProperties = {
    containerType: "size",
    position: "relative",
    overflow: "hidden",
    width: exact ? `${width}px` : "100%",
    height: exact ? `${height}px` : undefined,
    aspectRatio: `${width} / ${height}`,
    background: resolveColor(spec.background, language) ?? "#ffffff",
    // Unhinted glyph widths scale with the size, so small previews wrap lines like the export.
    textRendering: "geometricPrecision",
  };
  return (
    <div ref={ref} style={root}>
      {spec.nodes.map((node) => {
        const frame = frames[node.id]!;
        return node.type === "text" ? (
          <TextNodeView
            key={node.id}
            node={node}
            frame={frame}
            text={textFor(node, copy, brand, language)}
            width={width}
            height={height}
            language={language}
            editing={editingId === node.id}
            onEditDone={(text) => onEditDone?.(node.id, text)}
          />
        ) : (
          <ShapeNodeView
            key={node.id}
            node={node}
            frame={frame}
            width={width}
            height={height}
            scale={scale}
            language={language}
          />
        );
      })}
    </div>
  );
}
