import type { EditorView } from "@tiptap/pm/view";
import type { DocNode } from "~/features/documents/doc";
import type { PageSize } from "~/features/documents/page-setup";
import { useRef } from "react";
import { Placeholder } from "@tiptap/extensions";
import { useEditor } from "@tiptap/react";
import { toast } from "sonner";
import { editorContent } from "~/features/documents/body-check";
import { Pagination } from "~/features/documents/components/pagination";
import { documentExtensions } from "~/features/documents/editor-extensions";
import { isImage, uploadImage } from "~/features/files/upload-image";

function insertImages(
  view: EditorView,
  files: File[],
  saveImage: typeof uploadImage,
  at?: number,
) {
  for (const file of files) {
    saveImage(file).then(
      (src) => {
        const node = view.state.schema.nodes.image!.create({ src });
        const tr =
          at === undefined
            ? view.state.tr.replaceSelectionWith(node)
            : view.state.tr.insert(
                Math.min(at, view.state.doc.content.size),
                node,
              );
        view.dispatch(tr);
      },
      (error: Error) => toast.error(error.message),
    );
  }
}

function imagesIn(data: DataTransfer | null) {
  return Array.from(data?.files ?? []).filter(isImage);
}

export function useDocumentEditor(
  document: { id: string; body: DocNode },
  options: {
    pageSize: PageSize;
    onChange: (body: DocNode) => void;
    onPages: (pages: number) => void;
    alwaysPaged?: boolean;
    saveImage?: typeof uploadImage;
  },
) {
  // The editor keeps its first options, so callbacks read the latest values through a ref.
  const latest = useRef(options);
  latest.current = options;
  // Set when the stored body does not fit the schema. The editor then shows an empty
  // document, and a save would delete the real text, so nothing is saved.
  const broken = useRef(false);

  return useEditor(
    {
      // The server renders DocView instead. The editor mounts in the browser.
      immediatelyRender: false,
      content: editorContent(document.body),
      enableContentCheck: true,
      onContentError: ({ editor, error }) => {
        broken.current = true;
        editor.setEditable(false);
        console.error(error);
        toast.error(
          "This document has content the editor cannot show. It is read-only, so nothing is lost.",
        );
      },
      extensions: [
        ...documentExtensions(),
        Placeholder.configure({ placeholder: "Start writing…" }),
        Pagination.configure({
          pageSize: () => latest.current.pageSize,
          onPages: (pages) => latest.current.onPages(pages),
          alwaysPaged: options.alwaysPaged,
        }),
      ],
      editorProps: {
        attributes: { class: "doc page-flow outline-none", spellcheck: "true" },
        handlePaste: (view, event) => {
          const files = imagesIn(event.clipboardData);
          if (files.length === 0) return false;
          insertImages(view, files, options.saveImage ?? uploadImage);
          return true;
        },
        handleDrop: (view, event, _slice, moved) => {
          const files = moved ? [] : imagesIn(event.dataTransfer);
          if (files.length === 0) return false;
          event.preventDefault();
          const at = view.posAtCoords({
            left: event.clientX,
            top: event.clientY,
          })?.pos;
          insertImages(view, files, options.saveImage ?? uploadImage, at);
          return true;
        },
      },
      onUpdate: ({ editor }) => {
        if (!broken.current)
          latest.current.onChange(editor.getJSON() as DocNode);
      },
    },
    [document.id],
  );
}
