import { FileIcon } from "~/features/browser/components/FileIcon";
import { previewKind } from "~/features/nodes/file-types";
import { TextPreview } from "~/features/preview/components/TextPreview";

export function FilePreview({
  src,
  name,
  mime,
  size,
}: {
  src: string;
  name: string;
  mime: string;
  size: number;
}) {
  const kind = previewKind(mime);
  if (kind === "image")
    return (
      <div className="bg-surface/60 rounded-panel grid min-h-0 flex-1 place-items-center overflow-auto p-4">
        <img
          src={src}
          alt={name}
          className="max-h-full max-w-full object-contain"
        />
      </div>
    );
  if (kind === "pdf")
    return (
      <iframe
        src={src}
        title={name}
        className="bg-surface rounded-panel min-h-0 w-full flex-1"
      />
    );
  if (kind === "video")
    return (
      <div className="rounded-panel grid min-h-0 flex-1 place-items-center overflow-hidden bg-black">
        <video src={src} controls className="max-h-full max-w-full" />
      </div>
    );
  if (kind === "audio")
    return (
      <div className="bg-surface/60 rounded-panel grid place-items-center gap-4 p-10">
        <FileIcon kind="file" mime={mime} className="size-10" />
        <audio src={src} controls className="w-full max-w-md" />
      </div>
    );
  if (kind === "text") return <TextPreview src={src} size={size} />;
  return (
    <div className="bg-surface/60 rounded-panel flex flex-col items-center gap-3 px-6 py-16 text-center">
      <FileIcon kind="file" mime={mime} className="size-10" />
      <p className="font-medium">No preview for this type of file</p>
      <p className="text-fg-muted text-sm">
        Download it to open it on your computer.
      </p>
    </div>
  );
}
