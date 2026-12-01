import type { CopyInput } from "~/features/copies/copy";
import type { DesignSpec } from "~/features/designs/spec";
import type { Format } from "~/features/export/formats";
import type { Language } from "~/features/languages/language";
import { cn } from "@soroi/ui";
import { Check } from "lucide-react";
import { PostCanvas } from "~/features/designs/components/PostCanvas";
import { FONTS } from "~/features/designs/spec";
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
  format: Format;
}) {
  const pick = usePick(postId);
  return (
    <button
      type="button"
      aria-pressed={picked}
      onClick={() => pick({ designId })}
      className="group flex w-full cursor-pointer flex-col gap-2 text-left"
    >
      <div
        className={cn(
          "design-card rounded-control relative overflow-hidden outline-offset-3 transition-[outline-color,transform] duration-150 ease-out",
          picked
            ? "outline-accent outline-2"
            : "outline-2 outline-transparent group-hover:-translate-y-0.5",
        )}
      >
        <PostCanvas
          spec={spec}
          copy={copy}
          brand={brand}
          language={language}
          width={format.width}
          height={format.height}
        />
      </div>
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
        <span className="text-fg-subtle ml-auto shrink-0">
          {FONTS[language?.headlineFont ?? spec.font].label}
        </span>
      </span>
    </button>
  );
}
