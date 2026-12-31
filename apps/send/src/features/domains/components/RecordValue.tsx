import { CopyButton } from "~/ui/CopyButton";

export function RecordValue({
  label,
  value,
}: {
  label: string;
  value: string;
}) {
  return (
    <div className="bg-raised/60 rounded-control flex items-center gap-3 py-0.5 pr-1 pl-3">
      <span className="text-caption text-fg-subtle w-14 shrink-0">{label}</span>
      <code className="min-w-0 flex-1 py-1 font-mono text-xs break-all">
        {value}
      </code>
      <CopyButton value={value} label={label.toLowerCase()} />
    </div>
  );
}
