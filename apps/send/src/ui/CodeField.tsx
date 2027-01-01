import { CopyButton } from "~/ui/CopyButton";

export function CodeField({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <span className="text-sm font-medium">{label}</span>
      <div className="bg-raised/60 rounded-control flex items-start gap-2 py-1 pr-1 pl-3">
        <pre className="min-w-0 flex-1 py-1.5 font-mono text-xs leading-5 wrap-anywhere whitespace-pre-wrap">
          {value}
        </pre>
        <CopyButton value={value} label={label} />
      </div>
    </div>
  );
}
