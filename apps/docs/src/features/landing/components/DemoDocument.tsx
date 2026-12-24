import type { Editor } from "@tiptap/react";
import type { ReactNode } from "react";
import type { DocNode } from "~/features/documents/doc";
import type { PageSize } from "~/features/documents/page-setup";
import { useEffect, useState } from "react";
import { cn } from "@soroi/ui";
import { EditorContent } from "@tiptap/react";
import { DocView } from "~/features/documents/components/DocView";
import { Paper } from "~/features/documents/components/Paper";
import { useDocumentEditor } from "~/features/documents/components/use-document-editor";
import { keepImage } from "~/features/landing/keep-image";

const nothing = () => undefined;

// The editor of the app on its paper, seen through a small window. Nothing is saved.
export function DemoDocument({
  document,
  pageSize = "a4",
  alwaysPaged = false,
  className,
  bar,
}: {
  document: { id: string; body: DocNode };
  pageSize?: PageSize;
  alwaysPaged?: boolean;
  className: string;
  bar: (editor: Editor | null, pages: number) => ReactNode;
}) {
  const [pages, setPages] = useState(1);
  const editor = useDocumentEditor(document, {
    pageSize,
    alwaysPaged,
    saveImage: keepImage,
    onChange: nothing,
    onPages: setPages,
  });

  // The pagination reads the paper size on its next pass.
  useEffect(() => {
    editor?.view.dispatch(editor.state.tr);
  }, [editor, pageSize]);

  return (
    <>
      {bar(editor, pages)}
      <div className={cn("docs-window paper-canvas", className)}>
        <div className="docs-scaled">
          <Paper pageSize={pageSize} pages={pages}>
            {editor ? (
              <EditorContent editor={editor} />
            ) : (
              <DocView doc={document.body} />
            )}
          </Paper>
        </div>
      </div>
    </>
  );
}
