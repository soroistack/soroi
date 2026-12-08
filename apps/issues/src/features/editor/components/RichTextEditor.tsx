import type { EditorView } from "@tiptap/pm/view";
import type { Editor } from "@tiptap/react";
import type { RefObject } from "react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { getMarkRange } from "@tiptap/core";
import { Placeholder } from "@tiptap/extensions";
import { EditorContent, useEditor } from "@tiptap/react";
import { LinkPopover } from "~/features/editor/components/LinkPopover";
import { LinkPreview } from "~/features/editor/components/LinkPreview";
import { editorExtensions } from "~/features/editor/editor-extensions";
import { linkAt, normalizeHref } from "~/features/editor/link-href";
import { Markdown } from "~/ui/Markdown";
import { prose } from "~/ui/prose-classes";

const placeholderClasses =
  "[&_.is-editor-empty:first-child]:before:text-fg-subtle [&_.is-editor-empty:first-child]:before:pointer-events-none [&_.is-editor-empty:first-child]:before:float-left [&_.is-editor-empty:first-child]:before:h-0 [&_.is-editor-empty:first-child]:before:content-[attr(data-placeholder)]";

const popoverWidth = 320;

type LinkUi =
  | { kind: "preview"; href: string; top: number; left: number }
  | {
      kind: "edit";
      href: string;
      top: number;
      left: number;
      from: number;
      to: number;
    };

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
  editorRef,
}: {
  value: string;
  onChange?: (markdown: string) => void;
  onBlur?: (markdown: string) => void;
  onSubmit?: () => void;
  placeholder?: string;
  label: string;
  autoFocus?: boolean;
  className?: string;
  // Lets a button next to the editor type into it, like the dictation button.
  editorRef?: RefObject<Editor | null>;
}) {
  const handlers = useRef({ onChange, onBlur, onSubmit });
  // effect: the editor keeps its callbacks from the first render, so they read the newest props here.
  useLayoutEffect(() => {
    handlers.current = { onChange, onBlur, onSubmit };
  });
  const emitted = useRef(value);
  const wrapRef = useRef<HTMLDivElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const [link, setLink] = useState<LinkUi | null>(null);
  const openOnClick = useRef<string | null>(null);
  const editOnClick = useRef(false);

  const placeBelow = (rect: { left: number; bottom: number }) => {
    const wrap = wrapRef.current?.getBoundingClientRect();
    if (!wrap) return { top: rect.bottom, left: rect.left };
    const left = Math.min(rect.left - wrap.left, wrap.width - popoverWidth);
    return { top: rect.bottom - wrap.top + 6, left: Math.max(0, left) };
  };

  const linkUnderCursor = (view: EditorView): LinkUi | null => {
    const { selection, schema, doc } = view.state;
    const linkType = schema.marks.link;
    if (!selection.empty || !linkType) return null;
    const range = getMarkRange(selection.$from, linkType);
    if (!range) return null;
    const mark = doc
      .nodeAt(range.from)
      ?.marks.find((item) => item.type === linkType);
    const href = String(mark?.attrs.href ?? "");
    return {
      kind: "edit",
      href,
      ...placeBelow(view.coordsAtPos(range.from)),
      ...range,
    };
  };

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
        class: `${prose} ${placeholderClasses} min-h-6 outline-none [&_a]:cursor-pointer [&.ProseMirror-focused_a]:cursor-text`,
      },
      // Links open on click while the editor is not in use, like on a read-only page. Once the
      // person clicks into the text, a click on a link opens the link popover instead.
      // Ctrl or Cmd + click always opens the link.
      handleDOMEvents: {
        mousedown: (view, event) => {
          openOnClick.current = null;
          editOnClick.current = false;
          const hit = linkAt(event.target, view.dom);
          if (!hit || event.button !== 0) return false;
          if (view.hasFocus() && !event.metaKey && !event.ctrlKey) {
            editOnClick.current = true;
            return false;
          }
          event.preventDefault();
          openOnClick.current = hit.href;
          setLink(null);
          return true;
        },
        click: (view, event) => {
          const hit = linkAt(event.target, view.dom);
          if (hit && hit.href === openOnClick.current)
            window.open(hit.href, "_blank", "noopener,noreferrer");
          else if (hit && editOnClick.current) setLink(linkUnderCursor(view));
          openOnClick.current = null;
          editOnClick.current = false;
          return Boolean(hit);
        },
        mouseover: (view, event) => {
          const hit = linkAt(event.target, view.dom);
          if (!hit || view.hasFocus()) return false;
          setLink({
            kind: "preview",
            href: hit.href,
            ...placeBelow(hit.anchor.getBoundingClientRect()),
          });
          return false;
        },
        mouseout: (view, event) => {
          const hit = linkAt(event.target, view.dom);
          if (hit && !hit.anchor.contains(event.relatedTarget as Node | null))
            setLink((current) =>
              current?.kind === "preview" ? null : current,
            );
          return false;
        },
      },
      handleKeyDown: (view, event) => {
        // The editor eats Escape, so the issue page never sees it. Leave the editor
        // instead; the next Escape goes back to the board.
        if (event.key === "Escape") {
          view.dom.blur();
          return true;
        }
        if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
          handlers.current.onSubmit?.();
          return Boolean(handlers.current.onSubmit);
        }
        return false;
      },
    },
    onFocus: () =>
      setLink((current) => (current?.kind === "preview" ? null : current)),
    onSelectionUpdate: ({ editor: current }) =>
      setLink((ui) =>
        ui?.kind === "edit" ? linkUnderCursor(current.view) : ui,
      ),
    onUpdate: ({ editor: current }) => {
      emitted.current = current.getMarkdown().trim();
      handlers.current.onChange?.(emitted.current);
    },
    onBlur: ({ editor: current, event }) => {
      if (!popoverRef.current?.contains(event.relatedTarget as Node | null))
        setLink(null);
      handlers.current.onBlur?.(current.getMarkdown().trim());
    },
  });

  // effect: the editor exists only after mount, so the parent's ref gets it here.
  useLayoutEffect(() => {
    if (editorRef) editorRef.current = editor;
  }, [editor, editorRef]);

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

  const closeLink = (at?: number) => {
    setLink(null);
    editor.chain().focus(at).run();
  };

  return (
    <div ref={wrapRef} className={`relative ${className}`}>
      <EditorContent editor={editor} />
      {link?.kind === "preview" && (
        <LinkPreview href={link.href} top={link.top} left={link.left} />
      )}
      {link?.kind === "edit" && (
        <LinkPopover
          href={link.href}
          top={link.top}
          left={link.left}
          containerRef={popoverRef}
          onApply={(input) => {
            const href = normalizeHref(input);
            const range = { from: link.from, to: link.to };
            const chain = editor.chain().focus().setTextSelection(range);
            (href ? chain.setLink({ href }) : chain.unsetLink())
              .setTextSelection(link.to)
              .run();
            setLink(null);
          }}
          onRemove={() => {
            editor
              .chain()
              .focus()
              .setTextSelection({ from: link.from, to: link.to })
              .unsetLink()
              .setTextSelection(link.to)
              .run();
            setLink(null);
          }}
          onClose={() => closeLink(link.to)}
          onFocusLeave={(next) => {
            if (next !== editor.view.dom) setLink(null);
          }}
        />
      )}
    </div>
  );
}
