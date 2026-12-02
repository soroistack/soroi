import { renderMarkdown } from "~/ui/markdown";
import { prose } from "~/ui/prose-classes";

export function Markdown({
  text,
  className = "",
}: {
  text: string;
  className?: string;
}) {
  return (
    <div
      className={`${prose} ${className}`}
      // markdown-it runs with html: false, so the output holds no markup from the text.
      dangerouslySetInnerHTML={{ __html: renderMarkdown(text) }}
    />
  );
}
