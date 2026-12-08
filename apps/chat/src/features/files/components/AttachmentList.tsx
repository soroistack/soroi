import type { AttachmentView } from "~/features/messages/server/service";
import { Download, FileText } from "lucide-react";
import {
  fileSizeLabel,
  fileUrl,
  isImageType,
} from "~/features/files/file-kind";

const MAX_WIDTH = 360;
const MAX_HEIGHT = 300;

// The space an image takes before it loads, so the list never jumps.
function fit(width: number, height: number) {
  const scale = Math.min(1, MAX_WIDTH / width, MAX_HEIGHT / height);
  return {
    width: Math.round(width * scale),
    aspectRatio: `${width} / ${height}`,
  };
}

export function AttachmentList({ files }: { files: AttachmentView[] }) {
  if (!files.length) return null;
  const images = files.filter((file) => isImageType(file.type));
  const others = files.filter((file) => !isImageType(file.type));
  return (
    <div className="mt-1.5 flex flex-col gap-2">
      {images.length ? (
        <div className="flex flex-wrap gap-2">
          {images.map((file) => (
            <a
              key={file.id}
              href={fileUrl(file)}
              target="_blank"
              rel="noopener"
              className="block max-w-full"
            >
              <img
                src={fileUrl(file)}
                alt={file.name}
                loading="lazy"
                style={
                  file.width && file.height
                    ? fit(file.width, file.height)
                    : undefined
                }
                className="rounded-control bg-raised block h-auto max-h-80 max-w-full object-contain"
              />
            </a>
          ))}
        </div>
      ) : null}
      {others.map((file) => (
        <a
          key={file.id}
          href={fileUrl(file)}
          download={file.name}
          className="rounded-control bg-raised/70 hover:bg-raised group/file flex w-fit max-w-full items-center gap-3 py-2 pr-3 pl-2.5 text-sm transition-colors"
        >
          <span className="bg-surface grid size-9 shrink-0 place-items-center rounded-md">
            <FileText className="text-fg-subtle size-4" />
          </span>
          <span className="flex min-w-0 flex-col">
            <span className="truncate font-medium">{file.name}</span>
            <span className="text-fg-subtle text-caption">
              {fileSizeLabel(file.size)}
            </span>
          </span>
          <Download className="text-fg-subtle group-hover/file:text-fg size-4 shrink-0" />
        </a>
      ))}
    </div>
  );
}
