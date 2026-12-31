import type { ResponseInfo } from "~/features/api-doc/api-doc";
import { useState } from "react";
import { cn } from "@soroi/ui";
import { exampleText } from "~/features/reference/example-text";
import { CodeBlock } from "~/ui/CodeBlock";
import { JsonText } from "~/ui/JsonText";

// The example answers of an endpoint. More than one gets a button for each status.
export function AnswerExample({ responses }: { responses: ResponseInfo[] }) {
  const examples = responses.filter((item) => item.example !== undefined);
  const [index, setIndex] = useState(0);
  const shown = examples[index] ?? examples[0];
  if (!shown) return null;
  const text = exampleText(shown.example);
  return (
    <CodeBlock
      value={text}
      title={
        <span className="flex flex-wrap items-center gap-1">
          Answer
          {examples.length > 1 ? (
            examples.map((item, at) => (
              <button
                key={at}
                type="button"
                aria-pressed={item === shown}
                onClick={() => setIndex(at)}
                className={cn(
                  "rounded-chip h-8 cursor-pointer px-2 font-mono transition-colors duration-150",
                  item === shown ? "text-fg bg-canvas" : "hover:text-fg",
                )}
              >
                {item.status}
              </button>
            ))
          ) : (
            <span className="text-fg ml-1 font-mono">{shown.status}</span>
          )}
        </span>
      }
    >
      <JsonText text={text} />
    </CodeBlock>
  );
}
