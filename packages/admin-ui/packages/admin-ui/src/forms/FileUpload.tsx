import { useRef, useState } from "react";
import { FileUp, X } from "lucide-react";
import { cn } from "../theme/class-names";

interface FileUploadProps {
  // The app uploads the files. The package only picks them.
  onFiles: (files: File[]) => void;
  accept?: string;
  multiple?: boolean;
  // Files already attached, shown as a list.
  files?: readonly { name: string; size?: number }[];
  onRemove?: (name: string) => void;
  hint?: string;
  className?: string;
}

function formatSize(bytes: number) {
  if (bytes < 1024 * 1024) return `${Math.ceil(bytes / 1024)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

export function FileUpload({
  onFiles,
  accept,
  multiple,
  files = [],
  onRemove,
  hint,
  className,
}: FileUploadProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);

  return (
    <div className={cn("flex flex-col gap-2", className)}>
      <button
        type="button"
        onClick={() => inputRef.current?.click()}
        onDragOver={(event) => {
          event.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(event) => {
          event.preventDefault();
          setDragging(false);
          onFiles(Array.from(event.dataTransfer.files));
        }}
        className={cn(
          "border-line-strong rounded-control flex cursor-pointer flex-col items-center gap-1.5 border border-dashed px-4 py-6 text-sm transition-colors",
          dragging ? "border-accent bg-accent-soft" : "hover:bg-hover",
        )}
      >
        <FileUp className="text-fg-subtle size-5" />
        <span>
          <span className="text-accent font-medium">Choose a file</span> or
          drop it here
        </span>
        {hint ? <span className="text-fg-subtle text-xs">{hint}</span> : null}
      </button>
      <input
        ref={inputRef}
        type="file"
        accept={accept}
        multiple={multiple}
        className="hidden"
        onChange={(event) => {
          onFiles(Array.from(event.target.files ?? []));
          event.target.value = "";
        }}
      />
      {files.length ? (
        <ul className="flex flex-col gap-1">
          {files.map((file) => (
            <li
              key={file.name}
              className="bg-muted rounded-chip flex items-center gap-2 px-2.5 py-1.5 text-sm"
            >
              <span className="flex-1 truncate">{file.name}</span>
              {file.size !== undefined ? (
                <span className="text-fg-subtle text-xs">
                  {formatSize(file.size)}
                </span>
              ) : null}
              {onRemove ? (
                <button
                  type="button"
                  aria-label={`Remove ${file.name}`}
                  onClick={() => onRemove(file.name)}
                  className="text-fg-subtle hover:text-fg cursor-pointer"
                >
                  <X className="size-3.5" />
                </button>
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
