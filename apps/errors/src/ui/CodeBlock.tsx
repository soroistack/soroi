import { CopyButton } from "~/ui/CopyButton";

export function CodeBlock({
  code,
  label,
  file,
}: {
  code: string;
  label: string;
  file?: string;
}) {
  return (
    <div className="rounded-control border-line bg-raised/50 overflow-hidden border">
      <div className="flex items-start gap-2 py-2 pr-2 pl-3">
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          {file ? (
            <span className="text-2xs text-fg-subtle font-mono">{file}</span>
          ) : null}
          <pre className="text-caption text-fg min-w-0 overflow-x-auto py-1 font-mono whitespace-pre">
            {code}
          </pre>
        </div>
        <CopyButton value={code} label={label} />
      </div>
    </div>
  );
}
