import type { ReactNode, Ref } from "react";
import { useImperativeHandle, useLayoutEffect, useRef, useState } from "react";
import { cn } from "@soroi/ui";
import { Placeholder } from "@tiptap/extensions";
import { Slice } from "@tiptap/pm/model";
import { EditorContent, useEditor } from "@tiptap/react";
import { EmojiSuggestions } from "~/features/emojis/components/EmojiSuggestions";
import { addLine } from "~/features/messages/components/format-commands";
import { FormatBar } from "~/features/messages/components/FormatBar";
import { LinkForm } from "~/features/messages/components/LinkForm";
import { MentionSuggestions } from "~/features/messages/components/MentionSuggestions";
import { messageProse } from "~/features/messages/components/message-prose";
import { useSuggestions } from "~/features/messages/components/use-suggestions";
import { bodyToDoc, docToBody } from "~/features/messages/message-doc";
import {
  INPUT_RULES,
  messageExtensions,
} from "~/features/messages/message-extensions";

export type MessageFieldHandle = {
  setBody: (body: string) => void;
  /** Puts text at the caret, with a space before it when a word is there. */
  insert: (text: string) => void;
  focus: () => void;
};

const placeholderClasses =
  "[&_.is-editor-empty:first-child]:before:text-fg-subtle [&_.is-editor-empty:first-child]:before:pointer-events-none [&_.is-editor-empty:first-child]:before:float-left [&_.is-editor-empty:first-child]:before:h-0 [&_.is-editor-empty:first-child]:before:content-[attr(data-placeholder)]";

// The text field for a message. People see formatted text; the body going in and out is plain text with markup.
export function MessageField({
  label,
  placeholder = "",
  initialBody = "",
  autoFocus = false,
  onChange,
  onSubmit,
  onEscape,
  onFiles,
  children,
  slim = false,
  start,
  end,
  className,
  ref,
}: {
  label: string;
  placeholder?: string;
  initialBody?: string;
  autoFocus?: boolean;
  onChange: (body: string) => void;
  onSubmit: (body: string) => void;
  onEscape?: () => void;
  onFiles?: (files: File[]) => void;
  /** Shown in the field above the text. */
  children?: ReactNode;
  /** One row: the text between the buttons, without the format bar. */
  slim?: boolean;
  /** Buttons before and after the format bar. */
  start?: ReactNode;
  end?: ReactNode;
  className?: string;
  ref?: Ref<MessageFieldHandle>;
}) {
  const [linking, setLinking] = useState(false);
  const editor = useEditor({
    // The server renders the placeholder below, so nothing jumps when the editor mounts.
    immediatelyRender: false,
    extensions: [...messageExtensions, Placeholder.configure({ placeholder })],
    content: bodyToDoc(initialBody),
    autofocus: autoFocus ? "end" : false,
    enableInputRules: INPUT_RULES,
    // Pasted text is read by clipboardTextParser below, with the same rules as a sent message.
    enablePasteRules: false,
    coreExtensionOptions: {
      clipboardTextSerializer: { blockSeparator: "\n" },
    },
    editorProps: {
      attributes: {
        role: "textbox",
        "aria-label": label,
        "aria-multiline": "true",
        class: cn(
          messageProse,
          placeholderClasses,
          "[&_:not(pre)>code]:bg-surface [&_pre]:bg-surface min-h-6 outline-none",
        ),
      },
      clipboardTextParser: (text, _context, _plain, view) => {
        const { content } = view.state.schema.nodeFromJSON(
          bodyToDoc(text.replace(/\r\n?/g, "\n")),
        );
        const openAt = (node: typeof content.firstChild) =>
          node?.type.name === "paragraph" ? 1 : 0;
        return new Slice(
          content,
          openAt(content.firstChild),
          openAt(content.lastChild),
        );
      },
      handlePaste: (_view, event) => {
        const files = [...(event.clipboardData?.files ?? [])];
        if (!files.length || !latest.current.onFiles) return false;
        latest.current.onFiles(files);
        return true;
      },
      handleKeyDown: (_view, event) => latest.current.onKeyDown(event),
    },
    onUpdate: ({ editor: current }) =>
      latest.current.onChange(docToBody(current.getJSON())),
  });
  const suggestions = useSuggestions(editor);

  function onKeyDown(event: KeyboardEvent) {
    if (!editor || event.isComposing) return false;
    if (suggestions.onKeyDown(event)) return true;
    const mod = event.ctrlKey || event.metaKey;
    if (mod && !event.shiftKey && !event.altKey && event.key === "k") {
      // Outside the text field Ctrl+K opens the "Jump to" palette.
      event.stopPropagation();
      setLinking(true);
      return true;
    }
    if (event.key === "Escape" && onEscape) {
      onEscape();
      return true;
    }
    if (event.key !== "Enter") return false;
    const line = editor.state.selection.$from.parent;
    // Tiptap turns "```" and Enter into a code block.
    if (!mod && /^```[a-z]*$/.test(line.textContent)) return false;
    if (event.shiftKey) addLine(editor);
    else if (!mod && line.type.spec.code) return false;
    else onSubmit(docToBody(editor.getJSON()));
    return true;
  }

  const latest = useRef({ onChange, onFiles, onKeyDown });
  // effect: the editor keeps its callbacks from the first render, so they read the newest ones here.
  useLayoutEffect(() => {
    latest.current = { onChange, onFiles, onKeyDown };
  });

  useImperativeHandle(ref, () => ({
    setBody: (body) =>
      editor?.commands.setContent(bodyToDoc(body), { emitUpdate: true }),
    insert: (text) => {
      if (!editor) return;
      const { $from } = editor.state.selection;
      const before = $from.parent.textBetween(0, $from.parentOffset);
      const gap = before && !/\s$/.test(before) ? " " : "";
      editor
        .chain()
        .focus()
        .insertContent({ type: "text", text: gap + text })
        .run();
    },
    focus: () => editor?.commands.focus(),
  }));

  const padding = slim ? "min-w-0 flex-1 px-1.5 py-1" : "px-3.5 pt-2.5 pb-1";
  const text = editor ? (
    <EditorContent
      editor={editor}
      className={cn("max-h-60 overflow-y-auto", padding)}
    />
  ) : (
    <p className={cn("text-fg-subtle truncate text-sm leading-6", padding)}>
      {placeholder}
    </p>
  );

  return (
    <div className="relative">
      {suggestions.choices.length ? (
        <EmojiSuggestions
          choices={suggestions.choices}
          picked={suggestions.picked}
          onChoose={suggestions.chooseEmoji}
          onHover={suggestions.setPicked}
        />
      ) : null}
      {suggestions.people.length ? (
        <MentionSuggestions
          members={suggestions.people}
          picked={suggestions.picked}
          onChoose={suggestions.choosePerson}
          onHover={suggestions.setPicked}
        />
      ) : null}
      {linking && editor ? (
        <LinkForm editor={editor} onClose={() => setLinking(false)} />
      ) : null}
      <div className={cn("flex flex-col", className)}>
        {children}
        {slim ? (
          <div className="flex items-end gap-1 p-1.5">
            {start}
            {text}
            {end}
          </div>
        ) : (
          <>
            {text}
            <div className="flex items-center gap-1 p-1.5 pt-0">
              {start}
              <FormatBar
                editor={editor}
                onLink={() => setLinking((open) => !open)}
              />
              {end}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
