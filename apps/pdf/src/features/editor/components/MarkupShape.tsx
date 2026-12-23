import type { PointerEvent } from "react";
import type { Markup } from "~/features/editing/edit-plan";
import { NOTE_SIZE } from "~/features/editing/edit-plan";

// One markup in the page's PDF space. The parent <g> maps PDF space to the screen.
export function MarkupShape({
  markup,
  selected,
  onPointerDown,
  onDoubleClick,
}: {
  markup: Markup;
  selected: boolean;
  onPointerDown?: (event: PointerEvent<SVGElement>) => void;
  onDoubleClick?: () => void;
}) {
  const common = {
    "data-markup": markup.id,
    className: selected ? "markup markup-selected" : "markup",
    onPointerDown,
    onDoubleClick,
  };
  switch (markup.kind) {
    case "highlight":
      return (
        <g {...common} fill={markup.color} style={{ mixBlendMode: "multiply" }}>
          {markup.rects.map(([x, y, width, height], at) => (
            <rect
              key={at}
              x={x}
              y={y}
              width={width}
              height={height}
              opacity={0.4}
            />
          ))}
        </g>
      );
    case "ink":
      return (
        <g {...common}>
          <polyline
            points={markup.points.map((point) => point.join(",")).join(" ")}
            fill="none"
            stroke="transparent"
            strokeWidth={Math.max(markup.width, 10)}
            strokeLinecap="round"
          />
          <polyline
            points={markup.points.map((point) => point.join(",")).join(" ")}
            fill="none"
            stroke={markup.color}
            strokeWidth={markup.width}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </g>
      );
    case "text":
      return (
        <text
          {...common}
          transform={`translate(${markup.x} ${markup.y}) rotate(${markup.rotate}) scale(1 -1)`}
          fontSize={markup.size}
          fill={markup.color}
          fontFamily="Helvetica, Arial, sans-serif"
          style={{ whiteSpace: "pre" }}
        >
          {markup.text.split("\n").map((line, at) => (
            <tspan key={at} x={0} dy={at === 0 ? 0 : markup.size * 1.2}>
              {line || " "}
            </tspan>
          ))}
        </text>
      );
    case "note":
      return (
        <g {...common} transform={`translate(${markup.x} ${markup.y})`}>
          <rect width={NOTE_SIZE} height={NOTE_SIZE} rx={2} fill="#ffd133" />
          <path
            d="M4 13H16M4 8H12"
            stroke="#735400"
            strokeWidth={1.4}
            strokeLinecap="round"
          />
        </g>
      );
    case "image":
      return (
        <image
          {...common}
          href={markup.png}
          transform={`translate(${markup.x} ${markup.y}) rotate(${markup.rotate}) scale(1 -1)`}
          x={0}
          y={-markup.height}
          width={markup.width}
          height={markup.height}
          preserveAspectRatio="none"
        />
      );
  }
}
