import { useRef } from "react";
import { Button } from "@soroi/ui";
import { Upload } from "lucide-react";
import { addUploads } from "~/features/upload/upload-store";

export function UploadButton() {
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <Button
        variant="primary"
        size="sm"
        onClick={() => input.current?.click()}
        aria-label="Upload"
      >
        <Upload />
        <span className="hidden sm:inline">Upload</span>
      </Button>
      <input
        ref={input}
        type="file"
        multiple
        accept="image/*,video/*,.dng,.cr2,.cr3,.nef,.arw,.raf,.orf,.rw2,.heic,.heif"
        className="hidden"
        onChange={(event) => {
          addUploads(event.target.files ?? []);
          event.target.value = "";
        }}
      />
    </>
  );
}
