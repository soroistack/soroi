import { cn } from "@soroi/ui";
import { renderMarkdown } from "~/features/markdown/render";

export function Markdown({
  text,
  className,
}: {
  text: string;
  className?: string;
}) {
  return (
    <div
      className={cn("markdown", className)}
      dangerouslySetInnerHTML={{ __html: renderMarkdown(text) }}
    />
  );
}
