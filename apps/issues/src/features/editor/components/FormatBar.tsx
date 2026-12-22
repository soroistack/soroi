import type { ChainedCommands, Editor } from "@tiptap/react";
import { useRef } from "react";
import { appRuns, isLocal } from "@soroi/suite/urls";
import { useEditorState } from "@tiptap/react";
import {
  Bold,
  Code,
  FolderOpen,
  ImagePlus,
  Italic,
  Link,
  LoaderCircle,
  Strikethrough,
  Underline,
} from "lucide-react";
import { BLOCK_COMMANDS } from "~/features/editor/block-commands";
import { FormatButton } from "~/features/editor/components/FormatButton";
import { isMac } from "~/features/editor/shortcut-label";
import { IMAGE_TYPES } from "~/features/files/file-limits";
import { SOROI_DOMAIN } from "~/platform/suite-domain";

const MARKS = [
  { id: "bold", label: "Bold", icon: Bold, keys: ["Mod", "B"] },
  { id: "italic", label: "Italic", icon: Italic, keys: ["Mod", "I"] },
  { id: "underline", label: "Underline", icon: Underline, keys: ["Mod", "U"] },
  {
    id: "strike",
    label: "Strikethrough",
    icon: Strikethrough,
    keys: ["Mod", "Shift", "S"],
  },
  { id: "code", label: "Inline code", icon: Code, keys: ["Mod", "E"] },
] as const;

const HEADINGS = BLOCK_COMMANDS.filter((command) =>
  command.id.startsWith("heading"),
);
const BLOCKS = BLOCK_COMMANDS.filter(
  (command) => command.id !== "paragraph" && !command.id.startsWith("heading"),
);

function run(
  editor: Editor | null,
  apply: (chain: ChainedCommands) => ChainedCommands,
) {
  if (editor) apply(editor.chain().focus()).run();
}

// Buttons for the formats the shortcuts and the "/" menu also give, plus links and images.
export function FormatBar({
  editor,
  uploading,
  onLink,
  onImages,
  onFromFiles,
}: {
  editor: Editor | null;
  uploading: boolean;
  onLink: () => void;
  onImages: (files: File[]) => void;
  onFromFiles: () => void;
}) {
  const imageInput = useRef<HTMLInputElement>(null);
  const active = useEditorState({
    editor,
    selector: ({ editor: current }) =>
      current
        ? [
            ...MARKS.filter((mark) => current.isActive(mark.id)).map(
              (mark) => mark.id as string,
            ),
            ...BLOCK_COMMANDS.filter((command) =>
              command.isActive(current),
            ).map((command) => command.id),
            ...(current.isActive("link") ? ["link"] : []),
          ]
        : [],
  });
  const on = new Set(active);
  const mac = editor ? isMac() : null;
  const disabled = !editor;

  return (
    <div
      role="toolbar"
      aria-label="Formatting"
      className="rounded-control bg-surface sticky top-26 z-10 flex max-w-full shrink-0 items-center gap-0.5 self-start overflow-x-auto p-1 in-[[role=dialog]]:top-0! md:top-16"
    >
      {HEADINGS.map((command) => (
        <FormatButton
          key={command.id}
          label={command.label}
          icon={command.icon}
          keys={command.keys}
          mac={mac}
          active={on.has(command.id)}
          disabled={disabled}
          onClick={() => run(editor, command.apply)}
        />
      ))}
      <span className="bg-line mx-1 h-5 w-px shrink-0" />
      {MARKS.map((mark) => (
        <FormatButton
          key={mark.id}
          label={mark.label}
          icon={mark.icon}
          keys={[...mark.keys]}
          mac={mac}
          active={on.has(mark.id)}
          disabled={disabled}
          onClick={() => run(editor, (chain) => chain.toggleMark(mark.id))}
        />
      ))}
      <FormatButton
        label="Link"
        icon={Link}
        keys={null}
        mac={mac}
        active={on.has("link")}
        disabled={disabled}
        onClick={onLink}
      />
      <span className="bg-line mx-1 h-5 w-px shrink-0" />
      {BLOCKS.map((command) => (
        <FormatButton
          key={command.id}
          label={command.label}
          icon={command.icon}
          keys={command.keys}
          mac={mac}
          active={on.has(command.id)}
          disabled={disabled}
          onClick={() => run(editor, command.apply)}
        />
      ))}
      <FormatButton
        label={uploading ? "Uploading image" : "Image"}
        icon={uploading ? LoaderCircle : ImagePlus}
        spin={uploading}
        keys={null}
        mac={mac}
        disabled={disabled || uploading}
        onClick={() => imageInput.current?.click()}
      />
      {appRuns("files", isLocal(SOROI_DOMAIN)) && (
        <FormatButton
          label="Attach from Files"
          icon={FolderOpen}
          keys={null}
          mac={mac}
          disabled={disabled || uploading}
          onClick={onFromFiles}
        />
      )}
      <input
        ref={imageInput}
        type="file"
        accept={IMAGE_TYPES.join(",")}
        multiple
        hidden
        onChange={(event) => {
          onImages(Array.from(event.target.files ?? []));
          event.target.value = "";
        }}
      />
    </div>
  );
}
