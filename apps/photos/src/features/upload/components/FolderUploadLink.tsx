import { useRef } from "react";
import { FolderUp } from "lucide-react";
import { addUploads } from "~/features/upload/upload-store";

// webkitdirectory picks a whole folder, with its subfolders. Every current browser supports it.
export function FolderUploadLink() {
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <button
        type="button"
        onClick={() => input.current?.click()}
        className="text-fg-muted hover:text-fg inline-flex cursor-pointer items-center gap-1.5 text-sm underline-offset-4 hover:underline"
      >
        <FolderUp className="size-4" />
        Upload a whole folder
      </button>
      <input
        ref={(node) => {
          input.current = node;
          node?.setAttribute("webkitdirectory", "");
        }}
        type="file"
        multiple
        className="hidden"
        onChange={(event) => {
          addUploads(event.target.files ?? []);
          event.target.value = "";
        }}
      />
    </>
  );
}
