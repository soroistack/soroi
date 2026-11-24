import { CopyButton } from "~/ui/CopyButton";

export function CopyBlock({ text }: { text: string }) {
  return (
    <div className="rounded-control border-line bg-raised/50 flex items-start gap-2 border p-3">
      <pre className="min-w-0 flex-1 overflow-x-auto font-mono text-xs leading-6">
        {text}
      </pre>
      <CopyButton text={text} />
    </div>
  );
}
