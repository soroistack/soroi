import { cn } from "~/ui/class-names";
import { CopyButton } from "~/ui/CopyButton";

export function CodeBlock({
  code,
  label,
  wrap = false,
}: {
  code: string;
  label: string;
  wrap?: boolean;
}) {
  return (
    <div className="rounded-control border-line bg-raised/50 flex items-start gap-2 border py-2 pr-2 pl-3">
      <pre
        className={cn(
          "text-caption text-fg-muted min-w-0 flex-1 overflow-x-auto py-1 font-mono",
          wrap ? "whitespace-pre-wrap" : "whitespace-pre",
        )}
      >
        {code}
      </pre>
      <CopyButton value={code} label={label} />
    </div>
  );
}
