import { FileText } from "lucide-react";
import { formatBytes, previewable } from "~/features/documents/format";

export function FilePreview({
  src,
  downloadHref,
  title,
  fileName,
  mime,
  size,
}: {
  src: string;
  downloadHref: string;
  title: string;
  fileName: string;
  mime: string;
  size: number;
}) {
  if (mime.startsWith("image/") && previewable(mime))
    return (
      <div className="bg-raised/60 rounded-panel flex justify-center p-4">
        <img src={src} alt={title} className="max-h-[80vh] object-contain" />
      </div>
    );
  if (previewable(mime))
    return (
      <iframe
        src={src}
        title={title}
        className="bg-raised/60 rounded-panel h-[80vh] w-full"
      />
    );
  return (
    <div className="bg-raised/60 rounded-panel flex flex-col items-center gap-3 px-6 py-16 text-center">
      <FileText className="text-fg-subtle size-10" />
      <p className="font-medium">{fileName}</p>
      <p className="text-fg-muted text-caption">
        {formatBytes(size)}. The browser cannot show this file.
      </p>
      <a
        href={downloadHref}
        className="text-accent text-sm font-medium hover:underline"
      >
        Download to read it
      </a>
    </div>
  );
}
