import type { CopyInput } from "~/features/copies/copy";
import type { DesignSpec } from "~/features/designs/spec";
import type { Format } from "~/features/export/formats";
import type { Language } from "~/features/languages/language";
import { cn } from "@soroi/ui";
import { Link } from "@tanstack/react-router";
import { Check, Pencil } from "lucide-react";
import { PostCanvas } from "~/features/designs/components/PostCanvas";
import { formatById } from "~/features/export/formats";
import { usePick } from "~/features/posts/use-pick";

export function DesignCard({
  postId,
  designId,
  spec,
  picked,
  copy,
  brand,
  language,
  format,
}: {
  postId: string;
  designId: string;
  spec: DesignSpec;
  picked: boolean;
  copy: CopyInput | null;
  brand: string;
  language: Language | null;
  // Null shows the design in its own main size.
  format: Format | null;
}) {
  const pick = usePick(postId);
  const size = format ?? formatById(spec.base);
  return (
    <div className="group flex flex-col gap-2">
      <button
        type="button"
        aria-pressed={picked}
        aria-label={`Pick ${spec.name}`}
        onClick={() => pick({ designId })}
        className={cn(
          "design-card rounded-control relative cursor-pointer overflow-hidden outline-offset-3 transition-[outline-color,transform] duration-150 ease-out",
          picked
            ? "outline-accent outline-2"
            : "outline-2 outline-transparent hover:-translate-y-0.5",
        )}
      >
        <PostCanvas
          spec={spec}
          copy={copy}
          brand={brand}
          language={language}
          width={size.width}
          height={size.height}
          formatId={size.id}
        />
      </button>
      <span className="text-caption flex items-center gap-1.5 px-0.5">
        {picked ? <Check className="text-accent size-3.5 shrink-0" /> : null}
        <span
          className={cn(
            "truncate",
            picked ? "text-fg font-medium" : "text-fg-muted",
          )}
        >
          {spec.name}
        </span>
        <Link
          to="/p/$postId/d/$designId"
          params={{ postId, designId }}
          className="text-fg-muted hover:text-accent ml-auto flex shrink-0 items-center gap-1 transition-colors"
        >
          <Pencil className="size-3" />
          Edit
        </Link>
      </span>
    </div>
  );
}
