import type { DesignNode } from "~/features/design/design";
import type { DocIndex } from "~/features/design/doc-index";
import { Link } from "@tanstack/react-router";
import { DesignThumb } from "~/features/design/components/DesignThumb";

type Item = { node: DesignNode; caption: string };

export function ThumbGrid({
  slug,
  items,
  index,
  size,
}: {
  slug: string;
  items: Item[];
  index: DocIndex;
  size: "screen" | "component";
}) {
  const [maxWidth, maxHeight] = size === "screen" ? [220, 360] : [260, 160];
  return (
    <ul className="flex flex-wrap gap-4">
      {items.map(({ node, caption }) => (
        <li key={node.id}>
          <Link
            to="/p/$project"
            params={{ project: slug }}
            search={{ node: node.id }}
            className="rounded-panel border-line bg-surface hover:border-accent/50 flex flex-col gap-3 border p-3 transition-colors"
          >
            <div
              className="bg-board rounded-control grid place-items-center p-3"
              style={{ minWidth: Math.min(maxWidth, 160) }}
            >
              <DesignThumb
                node={node}
                index={index}
                maxWidth={maxWidth}
                maxHeight={maxHeight}
              />
            </div>
            <div className="flex flex-col">
              <span className="text-fg text-sm font-medium">{node.name}</span>
              <span className="text-fg-subtle text-caption">{caption}</span>
            </div>
          </Link>
        </li>
      ))}
    </ul>
  );
}
