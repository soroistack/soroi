import type { Editor } from "@tiptap/react";
import { useEffect, useLayoutEffect, useRef } from "react";
import { DictateButton } from "@soroi/ui";
import { RichTextEditor } from "~/features/editor/components/RichTextEditor";
import { insertDictation } from "~/features/editor/insert-dictation";

export function IssueDescriptionEditor({
  description,
  onSave,
}: {
  description: string;
  onSave: (description: string) => void;
}) {
  const editor = useRef<Editor | null>(null);
  const saved = useRef(description);
  const pending = useRef<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const flush = () => {
    clearTimeout(timer.current);
    const next = pending.current;
    pending.current = null;
    if (next === null || next === saved.current) return;
    saved.current = next;
    onSave(next);
  };
  const flushRef = useRef(flush);
  // effect: the unmount cleanup below needs the newest flush, which holds the newest onSave.
  useLayoutEffect(() => {
    flushRef.current = flush;
  });

  // effect: leaving the issue page unmounts the editor, so a change still waiting to save goes out now.
  useEffect(() => () => flushRef.current(), []);

  return (
    <div className="flex items-start gap-1">
      <RichTextEditor
        value={description}
        label="Description"
        placeholder="Add a description…"
        className="-mx-2 min-w-0 flex-1 px-2 py-1"
        editorRef={editor}
        onChange={(markdown) => {
          pending.current = markdown;
          clearTimeout(timer.current);
          timer.current = setTimeout(flush, 800);
        }}
        onBlur={flush}
      />
      <DictateButton
        compact
        onText={(text) =>
          editor.current && insertDictation(editor.current, text)
        }
      />
    </div>
  );
}
