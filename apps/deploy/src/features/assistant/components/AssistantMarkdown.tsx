import type { Inline } from "~/features/assistant/markdown";
import { useMemo } from "react";
import { parseMarkdown } from "~/features/assistant/markdown";

function renderInlines(inlines: Inline[]) {
  return inlines.map((inline, index) => {
    const key = `${index}-${inline.type}`;
    switch (inline.type) {
      case "text":
        return <span key={key}>{inline.text}</span>;
      case "strong":
        return (
          <strong key={key} className="text-fg font-semibold">
            {inline.text}
          </strong>
        );
      case "em":
        return <em key={key}>{inline.text}</em>;
      case "code":
        return (
          <code
            key={key}
            className="rounded-chip bg-raised text-fg px-1 py-0.5 font-mono text-[0.8125em]"
          >
            {inline.text}
          </code>
        );
      case "link":
        return (
          <a
            key={key}
            href={inline.href}
            rel="noreferrer noopener"
            target={inline.href.startsWith("/") ? undefined : "_blank"}
            className="text-ion decoration-ion/40 hover:decoration-ion underline underline-offset-2"
          >
            {inline.text}
          </a>
        );
    }
  });
}

export function AssistantMarkdown({ text }: { text: string }) {
  const blocks = useMemo(() => parseMarkdown(text), [text]);
  return (
    <div className="text-fg flex flex-col gap-2.5 text-sm leading-relaxed">
      {blocks.map((block, index) => {
        const key = `${index}-${block.type}`;
        switch (block.type) {
          case "paragraph":
            return <p key={key}>{renderInlines(block.inlines)}</p>;
          case "heading":
            return (
              <p key={key} className="font-semibold">
                {renderInlines(block.inlines)}
              </p>
            );
          case "list": {
            const List = block.ordered ? "ol" : "ul";
            return (
              <List
                key={key}
                className={`flex flex-col gap-1 pl-5 ${block.ordered ? "list-decimal" : "list-disc"} marker:text-fg-subtle`}
              >
                {block.items.map((item, itemIndex) => (
                  <li key={itemIndex}>{renderInlines(item)}</li>
                ))}
              </List>
            );
          }
          case "code":
            return (
              <pre
                key={key}
                className="rounded-control border-line bg-raised/60 overflow-x-auto border p-3 font-mono text-xs"
              >
                {block.text}
              </pre>
            );
        }
      })}
    </div>
  );
}
