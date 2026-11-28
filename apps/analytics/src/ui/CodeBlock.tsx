import { CopyButton } from "~/ui/CopyButton";

export function CodeBlock({ code, label }: { code: string; label?: string }) {
  return (
    <div className="rounded-control border-line bg-raised/60 flex items-start gap-2 border py-2 pr-1.5 pl-3">
      <pre className="min-w-0 flex-1 overflow-x-auto py-1.5 font-mono text-xs leading-5 break-all whitespace-pre-wrap">
        {code}
      </pre>
      <CopyButton text={code} label={label} />
    </div>
  );
}
