import type { Editor } from "@tiptap/react";
import { useRef } from "react";
import { Button } from "@soroi/ui";
import { ImagePlus } from "lucide-react";
import { toast } from "sonner";
import { IMAGE_TYPES } from "~/features/files/file-limits";
import { uploadImage } from "~/features/files/upload-image";

export function ImageButton({
  editor,
  pageId,
}: {
  editor: Editor | null;
  pageId: string;
}) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <Button
        variant="ghost"
        size="sm"
        disabled={!editor}
        onClick={() => input.current?.click()}
      >
        <ImagePlus />
        Image
      </Button>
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
            uploadImage(file, pageId).then(
              (src) => editor?.chain().focus().setImage({ src }).run(),
              (error: Error) => toast.error(error.message),
            );
          }
        }}
      />
    </>
  );
}
