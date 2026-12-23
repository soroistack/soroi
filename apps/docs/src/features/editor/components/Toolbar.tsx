import type { Editor } from "@tiptap/react";
import type { BlockStyle } from "~/features/editor/components/use-toolbar-state";
import { useState } from "react";
import {
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  Baseline,
  Bold,
  Highlighter,
  Italic,
  Link2,
  List,
  ListOrdered,
  Redo2,
  RemoveFormatting,
  SeparatorHorizontal,
  Strikethrough,
  Underline,
  Undo2,
} from "lucide-react";
import {
  DEFAULT_FONT,
  DEFAULT_FONT_SIZE,
  FONT_SIZES,
  FONTS,
} from "~/features/documents/page-setup";
import {
  ColorMenu,
  HIGHLIGHT_COLORS,
  TEXT_COLORS,
} from "~/features/editor/components/ColorMenu";
import { ImageButton } from "~/features/editor/components/ImageButton";
import { LinkDialog } from "~/features/editor/components/LinkDialog";
import { TableMenu } from "~/features/editor/components/TableMenu";
import { ToolbarButton } from "~/features/editor/components/ToolbarButton";
import { ToolbarDivider } from "~/features/editor/components/ToolbarDivider";
import { ToolbarSelect } from "~/features/editor/components/ToolbarSelect";
import { useToolbarState } from "~/features/editor/components/use-toolbar-state";

const BLOCK_STYLES: { value: BlockStyle; label: string }[] = [
  { value: "paragraph", label: "Normal text" },
  { value: "h1", label: "Heading 1" },
  { value: "h2", label: "Heading 2" },
  { value: "h3", label: "Heading 3" },
  { value: "h4", label: "Heading 4" },
];

const ALIGN_BUTTONS = [
  {
    value: "left",
    label: "Align left",
    shortcut: "Ctrl+Shift+L",
    Icon: AlignLeft,
  },
  {
    value: "center",
    label: "Center",
    shortcut: "Ctrl+Shift+E",
    Icon: AlignCenter,
  },
  {
    value: "right",
    label: "Align right",
    shortcut: "Ctrl+Shift+R",
    Icon: AlignRight,
  },
  {
    value: "justify",
    label: "Justify",
    shortcut: "Ctrl+Shift+J",
    Icon: AlignJustify,
  },
] as const;

export function Toolbar({ editor }: { editor: Editor | null }) {
  const state = useToolbarState(editor);
  const [linkOpen, setLinkOpen] = useState(false);
  const ready = editor !== null && state !== null;
  const chain = () => editor!.chain().focus();

  return (
    <div
      role="toolbar"
      aria-label="Formatting"
      className="flex min-w-0 items-center gap-0.5 overflow-x-auto px-2 py-1"
    >
      <ToolbarButton
        label="Undo"
        shortcut="Ctrl+Z"
        disabled={!state?.canUndo}
        onClick={() => chain().undo().run()}
      >
        <Undo2 />
      </ToolbarButton>
      <ToolbarButton
        label="Redo"
        shortcut="Ctrl+Shift+Z"
        disabled={!state?.canRedo}
        onClick={() => chain().redo().run()}
      >
        <Redo2 />
      </ToolbarButton>
      <ToolbarDivider />
      <ToolbarSelect
        label="Text style"
        className="w-32"
        disabled={!ready}
        value={state?.block ?? "paragraph"}
        options={BLOCK_STYLES}
        onChange={(value) => {
          if (value === "paragraph") chain().setParagraph().run();
          else
            chain()
              .setHeading({ level: Number(value.slice(1)) as 1 | 2 | 3 | 4 })
              .run();
        }}
      />
      <ToolbarDivider />
      <ToolbarSelect
        label="Font"
        className="w-36"
        disabled={!ready}
        value={state?.font ?? DEFAULT_FONT.name}
        options={FONTS.map((font) => ({
          value: font.name,
          label: font.name,
          style: { fontFamily: font.css },
        }))}
        onChange={(value) => {
          const font = FONTS.find((item) => item.name === value)!;
          if (font === DEFAULT_FONT) chain().unsetFontFamily().run();
          else chain().setFontFamily(font.css).run();
        }}
      />
      <ToolbarSelect
        label="Font size"
        className="w-16 tabular-nums"
        disabled={!ready}
        value={String(state?.size ?? DEFAULT_FONT_SIZE)}
        options={[
          ...(state?.size && !FONT_SIZES.includes(state.size)
            ? [state.size]
            : []),
          ...FONT_SIZES,
        ]
          .sort((a, b) => a - b)
          .map((size) => ({ value: String(size), label: String(size) }))}
        onChange={(value) => {
          if (Number(value) === DEFAULT_FONT_SIZE)
            chain().unsetFontSize().run();
          else chain().setFontSize(`${value}pt`).run();
        }}
      />
      <ToolbarDivider />
      <ToolbarButton
        label="Bold"
        shortcut="Ctrl+B"
        active={state?.bold}
        disabled={!ready}
        onClick={() => chain().toggleBold().run()}
      >
        <Bold />
      </ToolbarButton>
      <ToolbarButton
        label="Italic"
        shortcut="Ctrl+I"
        active={state?.italic}
        disabled={!ready}
        onClick={() => chain().toggleItalic().run()}
      >
        <Italic />
      </ToolbarButton>
      <ToolbarButton
        label="Underline"
        shortcut="Ctrl+U"
        active={state?.underline}
        disabled={!ready}
        onClick={() => chain().toggleUnderline().run()}
      >
        <Underline />
      </ToolbarButton>
      <ToolbarButton
        label="Strikethrough"
        shortcut="Ctrl+Shift+S"
        active={state?.strike}
        disabled={!ready}
        onClick={() => chain().toggleStrike().run()}
      >
        <Strikethrough />
      </ToolbarButton>
      <ColorMenu
        label="Text colour"
        icon={<Baseline />}
        colors={TEXT_COLORS}
        current={state?.color ?? null}
        clearLabel="Automatic"
        disabled={!ready}
        onPick={(color) => chain().setColor(color).run()}
        onClear={() => chain().unsetColor().run()}
      />
      <ColorMenu
        label="Highlight"
        icon={<Highlighter />}
        colors={HIGHLIGHT_COLORS}
        current={state?.highlight ?? null}
        clearLabel="No highlight"
        disabled={!ready}
        onPick={(color) => chain().setHighlight({ color }).run()}
        onClear={() => chain().unsetHighlight().run()}
      />
      <ToolbarDivider />
      {ALIGN_BUTTONS.map(({ value, label, shortcut, Icon }) => (
        <ToolbarButton
          key={value}
          label={label}
          shortcut={shortcut}
          active={state?.align === value}
          disabled={!ready}
          onClick={() => chain().setTextAlign(value).run()}
        >
          <Icon />
        </ToolbarButton>
      ))}
      <ToolbarDivider />
      <ToolbarButton
        label="Bulleted list"
        shortcut="Ctrl+Shift+8"
        active={state?.bulletList}
        disabled={!ready}
        onClick={() => chain().toggleBulletList().run()}
      >
        <List />
      </ToolbarButton>
      <ToolbarButton
        label="Numbered list"
        shortcut="Ctrl+Shift+7"
        active={state?.orderedList}
        disabled={!ready}
        onClick={() => chain().toggleOrderedList().run()}
      >
        <ListOrdered />
      </ToolbarButton>
      <ToolbarDivider />
      <ToolbarButton
        label="Link"
        active={state?.link}
        disabled={!ready}
        onClick={() => setLinkOpen(true)}
      >
        <Link2 />
      </ToolbarButton>
      <ImageButton editor={editor} />
      {editor ? (
        <TableMenu editor={editor} inTable={state?.inTable ?? false} />
      ) : null}
      <ToolbarButton
        label="Page break"
        shortcut="Ctrl+Enter"
        disabled={!ready}
        onClick={() => chain().setPageBreak().run()}
      >
        <SeparatorHorizontal />
      </ToolbarButton>
      <ToolbarDivider />
      <ToolbarButton
        label="Clear formatting"
        disabled={!ready}
        onClick={() => chain().unsetAllMarks().clearNodes().run()}
      >
        <RemoveFormatting />
      </ToolbarButton>
      {linkOpen && editor ? (
        <LinkDialog editor={editor} onClose={() => setLinkOpen(false)} />
      ) : null}
    </div>
  );
}
