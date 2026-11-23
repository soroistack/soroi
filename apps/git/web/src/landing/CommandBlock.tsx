import { CopyButton } from "../ui/CopyButton";

// CommandBlock shows shell commands with a prompt and copies them without it.
export function CommandBlock({ lines }: { lines: string[] }) {
  return (
    <div className="flex items-start gap-3 rounded-control border border-line bg-surface py-2 pr-2 pl-4 shadow-highlight">
      <pre className="min-w-0 flex-1 overflow-x-auto py-1.5 font-mono text-caption leading-6">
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
