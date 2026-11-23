import { CopyButton } from "../ui/CopyButton";

export function CodeSnippet({ title, code }: { title: string; code: string }) {
  return (
    <div className="overflow-hidden rounded-lg border border-line bg-panel">
      <div className="flex items-center justify-between border-b border-line px-4 py-2">
        <span className="text-sm font-medium">{title}</span>
        <CopyButton text={code} />
      </div>
      <pre className="overflow-x-auto px-4 py-3 font-mono text-xs leading-5">{code}</pre>
    </div>
  );
}
