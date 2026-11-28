import type { SourceContext } from "~/features/events/event-types";
import { cn } from "~/ui/class-names";

export function SourceLines({
  context,
  lineno,
}: {
  context: SourceContext;
  lineno: number;
}) {
  const first = lineno - context.pre.length;
  const lines = [...context.pre, context.line, ...context.post];
  return (
    <div className="border-line bg-canvas/60 overflow-x-auto border-t py-2">
      <table className="w-full font-mono text-xs leading-5">
        <tbody>
          {lines.map((line, index) => {
            const number = first + index;
            const isError = number === lineno;
            return (
              <tr key={number} className={cn(isError && "bg-danger/10")}>
                <td
                  className={cn(
                    "w-12 pr-3 text-right align-top tabular-nums select-none",
                    isError ? "text-danger" : "text-fg-subtle",
                  )}
                >
                  {number}
                </td>
                <td
                  className={cn(
                    "pr-4 whitespace-pre",
                    isError ? "text-fg" : "text-fg-muted",
                  )}
                >
                  {line || " "}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
