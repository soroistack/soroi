import type { Editor } from "@tiptap/react";
import { useEditorState } from "@tiptap/react";
import { fontOf, pointsOf } from "~/features/documents/page-setup";

export type BlockStyle = "paragraph" | "h1" | "h2" | "h3" | "h4";
export type Alignment = "left" | "center" | "right" | "justify";

const ALIGNMENTS: Alignment[] = ["center", "right", "justify"];

// What the toolbar shows for the current selection. It re-renders only when one of these changes.
export function useToolbarState(editor: Editor | null) {
  return useEditorState({
    editor,
    selector: ({ editor: e }) => {
      if (!e) return null;
      const level = [1, 2, 3, 4].find((n) =>
        e.isActive("heading", { level: n }),
      );
      const style = e.getAttributes("textStyle");
      return {
        block: (level ? `h${level}` : "paragraph") as BlockStyle,
        bold: e.isActive("bold"),
        italic: e.isActive("italic"),
        underline: e.isActive("underline"),
        strike: e.isActive("strike"),
        font: fontOf(style.fontFamily)?.name ?? null,
        size: pointsOf(style.fontSize),
        color: typeof style.color === "string" ? style.color : null,
        highlight: e.isActive("highlight")
          ? String(e.getAttributes("highlight").color ?? "")
          : null,
        align:
          ALIGNMENTS.find((align) => e.isActive({ textAlign: align })) ??
          ("left" as Alignment),
        bulletList: e.isActive("bulletList"),
        orderedList: e.isActive("orderedList"),
        link: e.isActive("link"),
        inTable: e.isActive("table"),
        canUndo: e.can().undo(),
        canRedo: e.can().redo(),
      };
    },
  });
}

export type ToolbarState = NonNullable<ReturnType<typeof useToolbarState>>;
