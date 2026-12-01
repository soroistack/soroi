import type { Frame, ShapeNode } from "~/features/designs/spec";
import type { Language } from "~/features/languages/language";
import { resolveColor, resolveRadius } from "~/features/designs/tokens";

// A box or a circle. Radius and outline are main-size pixels, times the size's scale.
export function ShapeNodeView({
  node,
  frame,
  width,
  height,
  scale,
  language,
}: {
  node: ShapeNode;
  frame: Frame;
  width: number;
  height: number;
  scale: number;
  language: Language | null;
}) {
  const unit = (px: number) => `${((px * scale) / width) * 100}cqw`;
  const stroke = resolveColor(node.stroke, language);
  return (
    <div
      data-node={node.id}
      aria-hidden
      style={{
        position: "absolute",
        left: `${(frame.x / width) * 100}cqw`,
        top: `${(frame.y / height) * 100}cqh`,
        width: `${(frame.w / width) * 100}cqw`,
        height: `${(frame.h / height) * 100}cqh`,
        display: frame.hidden ? "none" : "block",
        opacity: node.opacity,
        boxSizing: "border-box",
        background: resolveColor(node.fill, language) ?? "transparent",
        borderRadius:
          node.shape === "ellipse"
            ? "50%"
            : unit(resolveRadius(node.radius, language)),
        border:
          stroke && node.strokeWidth > 0
            ? `${unit(node.strokeWidth)} solid ${stroke}`
            : undefined,
      }}
    />
  );
}
