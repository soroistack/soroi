import type { DrawnShape } from "~/features/summary/board-drawing";
import { cn } from "@soroi/ui";

// HTML inside the SVG, so the browser wraps and centres the text.
export function BoardLabel({ shape }: { shape: DrawnShape }) {
  const { label, type } = shape;
  if (!label) return null;
  const onLine = type === "arrow" || type === "line";
  return (
    <foreignObject
      x={label.x}
      y={label.y}
      width={label.width}
      height={label.height}
      className="overflow-visible"
    >
      <div
        className={cn(
          "font-board grid h-full leading-tight",
          type === "text"
            ? "content-start"
            : "place-content-center text-center",
          label.wraps
            ? "wrap-break-word whitespace-pre-wrap"
            : "whitespace-pre",
        )}
        style={{ fontSize: label.size, color: label.colour }}
      >
        <span className={cn(onLine && "bg-white px-1")}>{label.text}</span>
      </div>
    </foreignObject>
  );
}
