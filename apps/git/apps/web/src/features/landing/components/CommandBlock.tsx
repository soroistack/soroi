import { CopyButton } from "~/ui/CopyButton";

// CommandBlock shows shell commands with a prompt and copies them without it.
export function CommandBlock({ lines }: { lines: string[] }) {
  return (
    <div className="rounded-control border-line bg-surface shadow-highlight flex items-start gap-3 border py-2 pr-2 pl-4">
      <pre className="text-caption min-w-0 flex-1 overflow-x-auto py-1.5 font-mono leading-6">
        {lines.map((l) => (
          <div key={l}>
            <span className="text-accent select-none">$ </span>
            {l}
          </div>
        ))}
      </pre>
      <CopyButton text={lines.join("\n")} label="Copy commands" />
    </div>
  );
}
