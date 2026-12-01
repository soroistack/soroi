import type { CSSProperties } from "react";
import type { Frame, TextNode } from "~/features/designs/spec";
import type { Language } from "~/features/languages/language";
import { resolveColor, resolveFont } from "~/features/designs/tokens";

// One text element. Lengths are in container units, so every preview size matches the export.
// While editing it becomes a plain editable box; Escape or a click outside ends the edit.
export function TextNodeView({
  node,
  frame,
  text,
  width,
  height,
  language,
  editing = false,
  onEditDone,
}: {
  node: TextNode;
  frame: Frame;
  text: string;
  width: number;
  height: number;
  language: Language | null;
  editing?: boolean;
  onEditDone?: (text: string) => void;
}) {
  const size = frame.size ?? node.size;
  const line2 = resolveColor(node.line2Color, language);
  const style: CSSProperties = {
    position: "absolute",
    left: `${(frame.x / width) * 100}cqw`,
    top: `${(frame.y / height) * 100}cqh`,
    width: `${(frame.w / width) * 100}cqw`,
    margin: 0,
    display: frame.hidden ? "none" : "block",
    opacity: node.opacity,
    fontFamily: `${resolveFont(node.font, language)}, sans-serif`,
    fontWeight: node.weight,
    fontSize: `${(size / width) * 100}cqw`,
    lineHeight: node.lineHeight,
    letterSpacing: `${node.letterSpacing}em`,
    textAlign: node.align,
    textTransform: node.uppercase ? "uppercase" : "none",
    color: resolveColor(node.color, language) ?? undefined,
    whiteSpace: "pre-wrap",
    overflowWrap: "break-word",
  };

  if (editing) {
    return (
      <div
        data-node={node.id}
        contentEditable="plaintext-only"
        suppressContentEditableWarning
        role="textbox"
        aria-multiline
        aria-label={`Edit ${node.name || "text"}`}
        ref={(element) => {
          if (element && document.activeElement !== element) {
            element.focus();
            document.getSelection()?.selectAllChildren(element);
          }
        }}
        onBlur={(event) => onEditDone?.(event.currentTarget.innerText)}
        onKeyDown={(event) => {
          if (event.key === "Escape") event.currentTarget.blur();
        }}
        style={{ ...style, outline: "none", cursor: "text" }}
      >
        {text}
      </div>
    );
  }

  const lines = text.split("\n");
  return (
    <div data-node={node.id} style={style}>
      {line2 && lines.length > 1
        ? lines.map((line, i) => (
            <span key={i} style={i > 0 ? { color: line2 } : undefined}>
              {i > 0 ? "\n" : ""}
              {line}
            </span>
          ))
        : text}
    </div>
  );
}
