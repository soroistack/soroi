import type { Editor } from "@tiptap/react";
import { useRef } from "react";
import { ImagePlus } from "lucide-react";
import { toast } from "sonner";
import { ToolbarButton } from "~/features/editor/components/ToolbarButton";
import { IMAGE_TYPES } from "~/features/files/file-limits";
import { uploadImage } from "~/features/files/upload-image";

export function ImageButton({ editor }: { editor: Editor | null }) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <ToolbarButton
        label="Image"
        disabled={!editor}
        onClick={() => input.current?.click()}
      >
        <ImagePlus />
      </ToolbarButton>
      <input
        ref={input}
        type="file"
        accept={IMAGE_TYPES.join(",")}
        multiple
        hidden
        onChange={(event) => {
          const files = Array.from(event.target.files ?? []);
          event.target.value = "";
          for (const file of files) {
            uploadImage(file).then(
              (src) => editor?.chain().focus().setImage({ src }).run(),
              (error: Error) => toast.error(error.message),
            );
          }
        }}
      />
    </>
  );
}
