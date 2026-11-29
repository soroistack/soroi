import type { Editor } from "@tiptap/react";
import type { DocNode } from "~/features/pages/doc";
import { EditorContent } from "@tiptap/react";
import { DocView } from "~/features/pages/components/DocView";
import { PageLinkChip } from "~/features/pages/components/PageLinkChip";

// Until the editor mounts in the browser, the same doc shows as read-only HTML.
export function PageBody({
  editor,
  doc,
}: {
  editor: Editor | null;
  doc: DocNode;
}) {
  if (!editor) {
    return (
      <div className="min-h-72">
        <DocView doc={doc} renderPageLink={(id) => <PageLinkChip id={id} />} />
      </div>
    );
  }
  return <EditorContent editor={editor} />;
}
