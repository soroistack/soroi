import type { Upload } from "~/features/posts/components/use-upload";
import { X } from "lucide-react";

export function ComposerFile({
  upload,
  onRemove,
}: {
  upload: Upload;
  onRemove: () => void;
}) {
  const style = {
    aspectRatio: `${upload.width} / ${upload.height}`,
    maxWidth: `${upload.width}px`,
  };
  return (
    <div className="rounded-control bg-raised relative overflow-hidden">
      {upload.kind === "video" ? (
        <video
          src={upload.previewUrl}
          muted
          playsInline
          className="mx-auto block max-h-80 w-full"
          style={style}
        />
      ) : (
        <img
          src={upload.previewUrl}
          alt=""
          className="mx-auto block max-h-80 w-full object-contain"
          style={style}
        />
      )}
      <button
        type="button"
        aria-label="Remove the file"
        onClick={onRemove}
        className="bg-surface/85 text-fg-muted hover:text-fg absolute top-2 right-2 grid size-7 cursor-pointer place-items-center rounded-full backdrop-blur-sm"
      >
        <X className="size-4" />
      </button>
      {upload.error ? (
        <p className="bg-danger/90 absolute inset-x-0 bottom-0 px-3 py-2 text-sm text-white">
          {upload.error}
        </p>
      ) : upload.mediaId ? null : (
        <span
          aria-label="Upload progress"
          className="bg-accent absolute bottom-0 left-0 h-1 transition-[width] duration-200"
          style={{ width: `${Math.round(upload.progress * 100)}%` }}
        />
      )}
    </div>
  );
}
