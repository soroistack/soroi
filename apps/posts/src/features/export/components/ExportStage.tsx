import type { ExportItem } from "~/features/export/export-item";
import type { Language } from "~/features/languages/language";
import { PostCanvas } from "~/features/designs/components/PostCanvas";

// Full-size canvases, off screen, only while an export runs.
export function ExportStage({
  items,
  brand,
  language,
  nodes,
}: {
  items: ExportItem[];
  brand: string;
  language: Language | null;
  nodes: Map<string, HTMLDivElement>;
}) {
  if (items.length === 0) return null;
  return (
    <div
      aria-hidden
      style={{ position: "fixed", top: 0, left: -40000, pointerEvents: "none" }}
    >
      {items.map((item) => (
        <PostCanvas
          key={item.key}
          ref={(node) => {
            if (node) nodes.set(item.key, node);
            else nodes.delete(item.key);
          }}
          spec={item.spec}
          copy={item.copy}
          brand={brand}
          language={language}
          width={item.format.width}
          height={item.format.height}
          formatId={item.format.id}
          exact
        />
      ))}
    </div>
  );
}
