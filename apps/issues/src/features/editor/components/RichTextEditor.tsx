import { useEffect, useLayoutEffect, useRef } from "react";
import { Placeholder } from "@tiptap/extensions";
import { EditorContent, useEditor } from "@tiptap/react";
import { editorExtensions } from "~/features/editor/editor-extensions";
import { Markdown } from "~/ui/Markdown";
import { prose } from "~/ui/prose-classes";

const placeholderClasses =
  "[&_.is-editor-empty:first-child]:before:text-fg-subtle [&_.is-editor-empty:first-child]:before:pointer-events-none [&_.is-editor-empty:first-child]:before:float-left [&_.is-editor-empty:first-child]:before:h-0 [&_.is-editor-empty:first-child]:before:content-[attr(data-placeholder)]";

// Rich text over Markdown. People see formatted text only: "[ ] " makes a checkbox, "- " a list,
// "# " a heading. The value going in and out stays Markdown, which the API and MCP use.
export function RichTextEditor({
  value,
  onChange,
  onBlur,
  onSubmit,
  placeholder = "",
  label,
  autoFocus = false,
  className = "",
}: {
  value: string;
  onChange?: (markdown: string) => void;
  onBlur?: (markdown: string) => void;
  onSubmit?: () => void;
  placeholder?: string;
  label: string;
  autoFocus?: boolean;
  className?: string;
}) {
  const handlers = useRef({ onChange, onBlur, onSubmit });
  // effect: the editor keeps its callbacks from the first render, so they read the newest props here.
  useLayoutEffect(() => {
    handlers.current = { onChange, onBlur, onSubmit };
  });
  const emitted = useRef(value);

  const editor = useEditor({
    extensions: [...editorExtensions, Placeholder.configure({ placeholder })],
    content: value,
    contentType: "markdown",
    // The server renders the Markdown view below, so the first paint has the text and nothing jumps.
    immediatelyRender: false,
    autofocus: autoFocus ? "end" : false,
    editorProps: {
      attributes: {
        "aria-label": label,
        "aria-multiline": "true",
        role: "textbox",
        class: `${prose} ${placeholderClasses} min-h-6 outline-none`,
      },
      handleKeyDown: (_view, event) => {
        if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
          handlers.current.onSubmit?.();
          return Boolean(handlers.current.onSubmit);
        }
        return false;
      },
    },
    onUpdate: ({ editor: current }) => {
      emitted.current = current.getMarkdown().trim();
      handlers.current.onChange?.(emitted.current);
    },
    onBlur: ({ editor: current }) =>
      handlers.current.onBlur?.(current.getMarkdown().trim()),
  });

  // effect: a new value from outside (a reset after send, another member's edit) replaces the text,
  // but never while the person types in this editor.
  useEffect(() => {
    if (!editor || value === emitted.current) return;
    if (editor.isFocused && value !== "") return;
    emitted.current = value;
    editor.commands.setContent(value, {
      contentType: "markdown",
      emitUpdate: false,
    });
  }, [editor, value]);

  if (!editor) {
    return (
      <div className={className}>
        {value.trim() ? (
          <Markdown text={value} />
        ) : (
          <p className="text-fg-subtle min-h-6 text-sm leading-6">
            {placeholder}
          </p>
        )}
      </div>
    );
  }
  return <EditorContent editor={editor} className={className} />;
}
