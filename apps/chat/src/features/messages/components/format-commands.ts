import type { Editor } from "@tiptap/react";
import { TextSelection } from "@tiptap/pm/state";

/** Shift+Enter: the next line, list item or quote line. An empty one leaves the list or quote. */
export function addLine(editor: Editor) {
  return editor
    .chain()
    .first(({ commands }) => [
      () => commands.newlineInCode(),
      () => commands.splitListItem("listItem"),
      () => commands.liftEmptyBlock(),
      () => commands.splitBlock(),
    ])
    .scrollIntoView()
    .run();
}

/** Takes the selection out of lists, quotes and code blocks, with one paragraph for each line. */
function plainLines(editor: Editor) {
  return editor
    .chain()
    .focus()
    .clearNodes()
    .command(({ tr }) => {
      const { $from, $to } = tr.selection;
      const breaks: number[] = [];
      tr.doc.nodesBetween($from.before(1), $to.after(1), (node, at) => {
        if (node.type.name === "hardBreak") breaks.push(at);
        for (let i = 0; i < (node.text?.length ?? 0); i++)
          if (node.text![i] === "\n") breaks.push(at + i);
      });
      for (const at of breaks.reverse()) tr.delete(at, at + 1).split(at);
      return true;
    });
}

export function toggleQuote(editor: Editor) {
  return editor.isActive("blockquote")
    ? editor.chain().focus().unsetBlockquote().run()
    : plainLines(editor).setBlockquote().run();
}

/** Makes one list of the selected lines. Tiptap's own command takes only one line at a time here. */
export function toggleList(editor: Editor, type: "bulletList" | "orderedList") {
  if (editor.isActive(type)) return plainLines(editor).run();
  if (editor.isActive("listItem"))
    return editor.chain().focus().toggleList(type, "listItem").run();
  return plainLines(editor)
    .command(({ tr, state }) => {
      const { bulletList, orderedList, listItem } = state.schema.nodes;
      const list = type === "bulletList" ? bulletList! : orderedList!;
      const start = tr.selection.$from.before(1);
      const lines: number[] = [];
      tr.doc.nodesBetween(start, tr.selection.$to.after(1), (_node, at) => {
        lines.push(at);
        return false;
      });
      for (const at of [...lines].reverse())
        tr.wrap(tr.doc.resolve(at + 1).blockRange()!, [
          { type: list },
          { type: listItem! },
        ]);
      // Each wrap adds two opening and two closing positions.
      for (let i = lines.length - 1; i > 0; i--) tr.join(lines[i]! + i * 4);
      return true;
    })
    .run();
}

/** Puts the selected lines into one block together. */
export function toggleCodeBlock(editor: Editor) {
  const lines = plainLines(editor);
  if (editor.isActive("codeBlock")) return lines.run();
  return lines
    .command(({ tr, state }) => {
      const from = tr.selection.$from.before(1);
      const to = tr.selection.$to.after(1);
      const text = tr.doc.textBetween(from, to, "\n");
      const block = state.schema.nodes.codeBlock!.create(
        null,
        text ? state.schema.text(text) : null,
      );
      tr.replaceWith(from, to, block);
      tr.setSelection(TextSelection.create(tr.doc, from + 1 + text.length));
      return true;
    })
    .run();
}
