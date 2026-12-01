import type { inferRouterOutputs } from "@trpc/server";
import type { CopyInput } from "~/features/copies/copy";
import type { Format } from "~/features/export/formats";
import type { Language } from "~/features/languages/language";
import type { AppRouter } from "~/platform/root-router";
import { DesignCard } from "~/features/designs/components/DesignCard";
import { gridFor } from "~/features/designs/preview-grid";
import { formatById } from "~/features/export/formats";

type DesignRow =
  inferRouterOutputs<AppRouter>["posts"]["get"]["designs"][number];

export function DesignRound({
  postId,
  designs,
  parent,
  pickedId,
  copy,
  brand,
  language,
  format,
}: {
  postId: string;
  designs: DesignRow[];
  parent: DesignRow | null;
  pickedId: string | null;
  copy: CopyInput | null;
  brand: string;
  language: Language | null;
  // Null shows every design in its own main size.
  format: Format | null;
}) {
  const first = designs[0];
  if (!first) return null;
  return (
    <div className="flex flex-col gap-3">
      <p className="text-fg-subtle text-caption">
        Round {first.round}
        {parent ? ` · from “${parent.spec.name}”` : ""}
        {first.instruction ? ` · ${first.instruction}` : ""}
      </p>
      <ul className={gridFor(format ?? formatById("instagram-portrait"))}>
        {designs.map((item) => (
          <li key={item.id}>
            <DesignCard
              postId={postId}
              designId={item.id}
              spec={item.spec}
              picked={item.id === pickedId}
              copy={copy}
              brand={brand}
              language={language}
              format={format}
            />
          </li>
        ))}
      </ul>
    </div>
  );
}
