import { ImageUp } from "lucide-react";
import { FolderUploadLink } from "~/features/upload/components/FolderUploadLink";
import { UploadButton } from "~/features/upload/components/UploadButton";

export function EmptyLibrary() {
  return (
    <div className="rounded-panel border-line-strong flex flex-col items-center gap-4 border border-dashed px-6 py-20 text-center">
      <span className="bg-accent/15 text-accent grid size-14 place-items-center rounded-full">
        <ImageUp className="size-6" />
      </span>
      <div className="flex max-w-md flex-col gap-1.5">
        <h2 className="font-display text-lg font-medium">
          Bring in your photos
        </h2>
        <p className="text-fg-muted text-sm">
          Drop photos and videos anywhere on this page, or pick them. Originals
          stay as they are, RAW and Live Photo videos too. On a phone, open this
          page and upload from the camera roll.
        </p>
      </div>
      <div className="flex flex-col items-center gap-3">
        <UploadButton />
        <FolderUploadLink />
      </div>
    </div>
  );
}
