import type { RepeatedPart } from "~/features/components-first/repeated-parts";
import type { DesignDocument } from "~/features/design/design";
import type { DocIndex } from "~/features/design/doc-index";
import { Component } from "lucide-react";
import { extractComponentOps } from "~/features/components-first/repeated-parts";
import { DesignThumb } from "~/features/design/components/DesignThumb";
import { useApplyOps } from "~/features/overview/use-apply-ops";
import { Button } from "~/ui/Button";

export function RepeatedPartsList({
  slug,
  doc,
  index,
  parts,
}: {
  slug: string;
  doc: DesignDocument;
  index: DocIndex;
  parts: RepeatedPart[];
}) {
  const apply = useApplyOps(slug);
  if (parts.length === 0)
    return (
      <p className="text-fg-muted text-sm">
        No repeated parts. Everything that repeats is a component.
      </p>
    );
  return (
    <ul className="flex flex-col gap-3">
      {parts.map((part) => {
        const first = index.byId.get(part.ids[0]!);
        if (!first) return null;
        return (
          <li
            key={part.signature}
            className="rounded-panel border-line bg-surface flex flex-wrap items-center gap-4 border p-3"
          >
            <div className="bg-board rounded-control p-2">
              <DesignThumb
                node={first}
                index={index}
                maxWidth={180}
                maxHeight={90}
              />
            </div>
            <div className="flex min-w-0 flex-1 flex-col">
              <span className="text-fg text-sm font-medium">{part.name}</span>
              <span className="text-fg-muted text-caption">
                Appears {part.ids.length} times with the same structure. The
                first becomes the main component, the others instances with
                their own texts.
              </span>
            </div>
            <Button
              size="sm"
              loading={apply.isPending}
              onClick={() => {
                const ops = extractComponentOps(doc, part.ids);
                if (ops) apply.mutate({ project: slug, ops });
              }}
            >
              <Component />
              Make component
            </Button>
          </li>
        );
      })}
    </ul>
  );
}
