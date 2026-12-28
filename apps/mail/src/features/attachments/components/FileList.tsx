import type { FileView } from "~/features/threads/server/service";
import { Paperclip } from "lucide-react";
import { fileSize } from "~/features/attachments/file-size";
import { useBox } from "~/features/mailbox/components/use-box";

export function FileList({
  messageId,
  files,
}: {
  messageId: string;
  files: FileView[];
}) {
  const box = useBox();
  if (files.length === 0) return null;
  return (
    <ul className="flex flex-wrap gap-2">
      {files.map((file) => (
        <li key={file.index} className="max-w-full">
          <a
            href={`/api/attachment/${messageId}/${file.index}?box=${box}`}
            download
            className="bg-raised/70 hover:bg-raised rounded-control flex items-center gap-2 px-3 py-2 text-sm transition-colors"
          >
            <Paperclip className="text-fg-subtle size-4 shrink-0" />
            <span className="min-w-0 truncate">{file.name}</span>
            <span className="text-fg-subtle text-2xs shrink-0 font-mono">
              {fileSize(file.size)}
            </span>
          </a>
        </li>
      ))}
    </ul>
  );
}
