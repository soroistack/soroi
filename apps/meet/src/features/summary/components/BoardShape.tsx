import type { DrawnShape } from "~/features/summary/board-drawing";
import { BoardLabel } from "~/features/summary/components/BoardLabel";

export function BoardShape({ shape }: { shape: DrawnShape }) {
  return (
    <g strokeLinecap="round">
      {shape.paths.map((path, i) => (
        <path
          key={i}
          d={path.d}
          stroke={path.stroke}
          strokeWidth={path.strokeWidth}
          strokeDasharray={shape.dash}
          fill={path.fill ?? "none"}
        />
      ))}
      {shape.heads.map((path, i) => (
        <path
          key={i}
          d={path.d}
          stroke={path.stroke}
          strokeWidth={path.strokeWidth}
          fill="none"
        />
      ))}
      <BoardLabel shape={shape} />
    </g>
  );
}
