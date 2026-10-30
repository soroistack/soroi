import type { ToolCallView } from "~/features/assistant/assistant";
import { useId, useState } from "react";
import { ChevronRight, CircleAlert, Wrench } from "lucide-react";
import { cn } from "~/ui/class-names";
import { Spinner } from "~/ui/Spinner";

function inputText(input: unknown) {
  const text = JSON.stringify(input, null, 2);
  return text === "{}" ? "No input." : text;
}

export function ToolCallChip({ call }: { call: ToolCallView }) {
  const [expanded, setExpanded] = useState(false);
  const detailsId = useId();
  const { result } = call;

  return (
    <div className="flex flex-col gap-2">
      <button
        type="button"
        aria-expanded={expanded}
        aria-controls={detailsId}
        onClick={() => setExpanded((value) => !value)}
        className={cn(
          "group rounded-chip border-line bg-raised/50 hover:border-line-strong hover:bg-raised flex min-h-8 max-w-full cursor-pointer items-center gap-2 self-start border px-2.5 py-1 text-left text-xs transition-[border-color,background-color] duration-150",
          result?.isError && "border-danger/35",
        )}
      >
        {result === null ? (
          <Spinner className="size-3.5" />
        ) : result.isError ? (
          <CircleAlert aria-hidden className="text-danger size-3.5 shrink-0" />
        ) : (
          <Wrench aria-hidden className="text-plasma size-3.5 shrink-0" />
        )}
        <span className="text-fg font-mono">{call.name}</span>
        <span aria-hidden className="text-fg-subtle">
          →
        </span>
        <span className="text-fg-muted truncate">
          {result === null ? "Running…" : result.summary}
        </span>
        <ChevronRight
          aria-hidden
          className={cn(
            "text-fg-subtle size-3.5 shrink-0 transition-transform duration-150",
            expanded && "rotate-90",
          )}
        />
      </button>
      {expanded ? (
        <div
          id={detailsId}
          className="rounded-control border-line bg-raised/40 flex flex-col gap-2 border p-3 text-xs"
        >
          <p className="text-fg-subtle">{call.title}</p>
          <p className="text-fg-muted">Input</p>
          <pre className="text-fg max-h-48 overflow-auto font-mono break-all whitespace-pre-wrap">
            {inputText(call.input)}
          </pre>
          {result ? (
            <>
              <p className="text-fg-muted">Output</p>
              <pre className="text-fg max-h-64 overflow-auto font-mono break-all whitespace-pre-wrap">
                {result.output}
              </pre>
            </>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
