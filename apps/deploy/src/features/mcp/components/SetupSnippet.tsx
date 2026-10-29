import { CopyButton } from "~/ui/CopyButton";

interface SetupSnippetProps {
  title: string;
  hint?: string;
  value: string;
}

export function SetupSnippet({ title, hint, value }: SetupSnippetProps) {
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-col gap-0.5">
        <h3 className="text-fg text-sm font-medium">{title}</h3>
        {hint ? <p className="text-fg-muted text-[0.8125rem]">{hint}</p> : null}
      </div>
      <div className="border-line bg-raised/50 rounded-control relative flex items-start gap-2 border p-3">
        <pre className="text-fg min-w-0 flex-1 overflow-x-auto font-mono text-[0.8125rem] leading-relaxed">
          {value}
        </pre>
        <CopyButton value={value} label={`${title} setup`} />
      </div>
    </div>
  );
}
