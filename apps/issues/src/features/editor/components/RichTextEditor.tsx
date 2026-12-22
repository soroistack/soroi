import type { EditorView } from "@tiptap/pm/view";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { AttachDialog } from "@soroi/ui";
import { getMarkRange } from "@tiptap/core";
import { Placeholder } from "@tiptap/extensions";
import { EditorContent, useEditor } from "@tiptap/react";
import { FormatBar } from "~/features/editor/components/FormatBar";
import { LinkPopover } from "~/features/editor/components/LinkPopover";
import { LinkPreview } from "~/features/editor/components/LinkPreview";
import { editorExtensions } from "~/features/editor/editor-extensions";
import { insertImages } from "~/features/editor/insert-images";
import { linkAt, normalizeHref } from "~/features/editor/link-href";
import { replacesText } from "~/features/editor/replaces-text";
import { SlashCommand, slashMenuKey } from "~/features/editor/slash-command";
import { IMAGE_TYPES, MAX_FILE_BYTES } from "~/features/files/file-limits";
import { copyImage, isImage, uploadImage } from "~/features/files/upload-image";
import { Markdown } from "~/ui/Markdown";
import { prose } from "~/ui/prose-classes";

const placeholderClasses =
  "[&_.is-editor-empty:first-child]:before:text-fg-subtle [&_.is-editor-empty:first-child]:before:pointer-events-none [&_.is-editor-empty:first-child]:before:float-left [&_.is-editor-empty:first-child]:before:h-0 [&_.is-editor-empty:first-child]:before:content-[attr(data-placeholder)]";

const popoverWidth = 320;

interface LinkEdit {
  kind: "edit";
  href: string;
  top: number;
  left: number;
  from: number;
  to: number;
  fromBar?: boolean;
}

type LinkUi =
  | { kind: "preview"; href: string; top: number; left: number }
  | LinkEdit;

// Rich text over Markdown. People see formatted text only: "[ ] " makes a checkbox, "- " a list,
// "# " a heading. The bar and the "/" menu give the same formats, and images are pasted, dropped or
// picked. The value going in and out stays Markdown, which the API and MCP use.
export function RichTextEditor({
  value,
  onChange,
  onBlur,
  onSubmit,
  onUploading,
  placeholder = "",
  label,
  autoFocus = false,
  className = "",
}: {
  value: string;
  onChange?: (markdown: string) => void;
  onBlur?: (markdown: string) => void;
  onSubmit?: (event: KeyboardEvent) => void;
  /** An image joins the text only after its upload, so a form waits with sending until then. */
  onUploading?: (uploading: boolean) => void;
  placeholder?: string;
  label: string;
  autoFocus?: boolean;
  className?: string;
}) {
  const handlers = useRef({ onChange, onBlur, onSubmit, onUploading });
  // effect: the editor keeps its callbacks from the first render, so they read the newest props here.
  useLayoutEffect(() => {
    handlers.current = { onChange, onBlur, onSubmit, onUploading };
  });
  const emitted = useRef(value);
  const previousValue = useRef(value);
  const wrapRef = useRef<HTMLDivElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const [link, setLink] = useState<LinkUi | null>(null);
  const openOnClick = useRef<string | null>(null);
  const editOnClick = useRef(false);
  const uploads = useRef(0);
  const [uploading, setUploading] = useState(false);
  const [picking, setPicking] = useState(false);

  const addImages = async (
    view: EditorView,
    images: (() => Promise<string>)[],
    at?: number,
  ) => {
    const count = (change: number) => {
      uploads.current += change;
      setUploading(uploads.current > 0);
      handlers.current.onUploading?.(uploads.current > 0);
    };
    count(1);
    await insertImages(view, images, at);
    count(-1);
  };

  const addUploads = (view: EditorView, files: File[], at?: number) =>
    addImages(
      view,
      files.map((file) => () => uploadImage(file)),
      at,
    );

  const placeBelow = (rect: { left: number; bottom: number }) => {
    const wrap = wrapRef.current?.getBoundingClientRect();
    if (!wrap) return { top: rect.bottom, left: rect.left };
    const left = Math.min(rect.left - wrap.left, wrap.width - popoverWidth);
    return { top: rect.bottom - wrap.top + 6, left: Math.max(0, left) };
  };

  const linkUnderCursor = (view: EditorView): LinkEdit | null => {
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
    extensions: [
      ...editorExtensions,
      SlashCommand,
      Placeholder.configure({ placeholder }),
    ],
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
      handlePaste: (view, event) => {
        const files = Array.from(event.clipboardData?.files ?? []).filter(
          isImage,
        );
        if (files.length === 0) return false;
        void addUploads(view, files);
        return true;
      },
      // Takes every file, also a wrong type: without this the browser opens it and leaves the page.
      handleDrop: (view, event, _slice, moved) => {
        const files = Array.from(event.dataTransfer?.files ?? []);
        if (moved || files.length === 0) return false;
        event.preventDefault();
        const at = view.posAtCoords({
          left: event.clientX,
          top: event.clientY,
        })?.pos;
        void addUploads(view, files, at);
        return true;
      },
      handleKeyDown: (view, event) => {
        // The editor eats Escape, so the issue page never sees it. Leave the editor
        // instead; the next Escape goes back to the board. An open "/" menu closes first.
        if (event.key === "Escape") {
          if (slashMenuKey.getState(view.state)?.active) {
            // A dialog around the editor closes on any Escape that reaches the document.
            event.stopPropagation();
            return false;
          }
          view.dom.blur();
          return true;
        }
        if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
          handlers.current.onSubmit?.(event);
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

  // effect: a new value from outside (a reset after send, another member's edit) replaces the text,
  // but never while the person types in this editor.
  useEffect(() => {
    const previous = previousValue.current;
    previousValue.current = value;
    if (
      !editor ||
      !replacesText({
        value,
        previous,
        typed: emitted.current,
        focused: editor.isFocused,
      })
    )
      return;
    emitted.current = value;
    editor.commands.setContent(value, {
      contentType: "markdown",
      emitUpdate: false,
    });
  }, [editor, value]);

  const editLink = () => {
    if (!editor) return;
    const { from, to } = editor.state.selection;
    setLink({
      kind: "edit",
      href: "",
      ...placeBelow(editor.view.coordsAtPos(from)),
      from,
      to,
      ...linkUnderCursor(editor.view),
      fromBar: true,
    });
  };

  // Tiptap's own focus() waits a frame. A dialog around the editor would take the focus before that.
  const leaveLinkField = () => {
    editor?.view.focus();
    setLink(null);
  };

  const applyLink = (current: LinkEdit, input: string) => {
    if (!editor) return;
    leaveLinkField();
    const href = normalizeHref(input);
    const { from, to } = current;
    if (href && from === to) {
      editor
        .chain()
        .focus()
        .insertContentAt(from, {
          type: "text",
          text: input.trim(),
          marks: [{ type: "link", attrs: { href } }],
        })
        .unsetMark("link")
        .run();
    } else {
      const chain = editor.chain().focus().setTextSelection({ from, to });
      (href ? chain.setLink({ href }) : chain.unsetLink())
        .setTextSelection(to)
        .run();
    }
  };

  return (
    <div ref={wrapRef} className={`relative flex flex-col gap-3 ${className}`}>
      <FormatBar
        editor={editor}
        uploading={uploading}
        onLink={editLink}
        onImages={(files) => {
          if (!editor) return;
          editor.commands.focus();
          void addUploads(editor.view, files);
        }}
        onFromFiles={() => setPicking(true)}
      />
      {picking && editor && (
        <AttachDialog
          limits={{
            types: IMAGE_TYPES,
            wrongType: "Not an image",
            maxBytes: MAX_FILE_BYTES,
          }}
          onClose={() => setPicking(false)}
          onAttach={(files) => {
            editor.commands.focus();
            return addImages(
              editor.view,
              files.map((file) => () => copyImage(file.id)),
            );
          }}
        />
      )}
      {editor ? (
        <EditorContent editor={editor} />
      ) : value.trim() ? (
        <Markdown text={value} />
      ) : (
        <p className="text-fg-subtle min-h-6 text-sm leading-6">
          {placeholder}
        </p>
      )}
      {link?.kind === "preview" && (
        <LinkPreview href={link.href} top={link.top} left={link.left} />
      )}
      {editor && link?.kind === "edit" && (
        <LinkPopover
          href={link.href}
          top={link.top}
          left={link.left}
          startInField={link.fromBar ?? false}
          containerRef={popoverRef}
          onApply={(input) => applyLink(link, input)}
          onRemove={() => applyLink(link, "")}
          onClose={() => {
            leaveLinkField();
            editor.commands.focus(link.to);
          }}
          onFocusLeave={(next) => {
            if (next !== editor.view.dom) setLink(null);
          }}
        />
      )}
    </div>
  );
}
