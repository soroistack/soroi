import { Highlight } from "@tiptap/extension-highlight";
import { Image } from "@tiptap/extension-image";
import { TableKit } from "@tiptap/extension-table";
import { TextAlign } from "@tiptap/extension-text-align";
import {
  Color,
  FontFamily,
  FontSize,
  TextStyle,
} from "@tiptap/extension-text-style";
import { StarterKit } from "@tiptap/starter-kit";
import { PageBreak } from "~/features/documents/page-break-node";

// The document schema. The editor and the .docx import use the same list, so an import
// keeps everything the editor can show.
export function documentExtensions() {
  return [
    StarterKit.configure({
      heading: { levels: [1, 2, 3, 4] },
      link: { openOnClick: false, autolink: true },
    }),
    TextStyle,
    FontFamily,
    FontSize,
    Color,
    Highlight.configure({ multicolor: true }),
    TextAlign.configure({
      types: ["heading", "paragraph"],
      alignments: ["left", "center", "right", "justify"],
    }),
    TableKit.configure({ table: { resizable: true, cellMinWidth: 48 } }),
    Image.configure({
      resize: {
        enabled: true,
        directions: ["bottom-right", "bottom-left"],
        minWidth: 48,
        minHeight: 24,
        alwaysPreserveAspectRatio: true,
      },
    }),
    PageBreak,
  ];
}
