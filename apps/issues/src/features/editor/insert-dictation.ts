import type { Editor } from "@tiptap/react";
import { dictatedText } from "@soroi/ui";
import { Selection } from "@tiptap/pm/state";

// Types a dictated phrase at the cursor, or at the end when the editor has no focus.
// It does not focus the editor, so a phone keeps its keyboard closed while you talk.
export function insertDictation(editor: Editor, text: string) {
  if (!editor.isFocused) {
    const { state } = editor;
    editor.view.dispatch(state.tr.setSelection(Selection.atEnd(state.doc)));
  }
  const { $from } = editor.state.selection;
  const before = $from.parent.textBetween(0, $from.parentOffset, "\n", " ");
  editor.commands.insertContent({
    type: "text",
    text: dictatedText(before, text),
  });
}
