import { CopyButton } from "~/ui/CopyButton";

export function CopyBlock({
  label,
  value,
  copyLabel,
}: {
  label: string;
  value: string;
  copyLabel: string;
}) {
  return (
    <div className="flex flex-col gap-2">
      <span className="text-fg-muted text-sm">{label}</span>
      <div className="bg-raised/60 rounded-control relative">
        <pre className="text-fg px-4 py-3 pr-12 font-mono text-sm leading-relaxed wrap-anywhere whitespace-pre-wrap">
          {value}
        </pre>
        <CopyButton
          value={value}
          label={copyLabel}
          className="absolute top-2.5 right-2.5"
        />
      </div>
    </div>
  );
}
