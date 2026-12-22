import { CornerUpLeft } from "lucide-react";

export function DemoBacklinks({ titles }: { titles: string[] }) {
  return (
    <div className="border-line-strong mt-4 flex flex-col gap-3 border-t border-dashed pt-6">
      <span className="text-fg-muted flex items-center gap-2 text-sm font-medium">
        <CornerUpLeft className="text-accent size-4" />
        Linked from {titles.length} {titles.length === 1 ? "page" : "pages"}
      </span>
      <span className="flex flex-wrap gap-2">
        {titles.map((title) => (
          <span
            key={title}
            className="rounded-control border-line-strong bg-raised/60 border px-3 py-1.5 text-sm font-medium"
          >
            {title}
          </span>
        ))}
      </span>
    </div>
  );
}
