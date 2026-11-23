import { CopyButton } from "../ui/CopyButton";

// CommandBlock shows shell commands with a prompt and copies them without it.
export function CommandBlock({ lines }: { lines: string[] }) {
  return (
    <div className="flex items-start gap-3 rounded-lg border border-line bg-panel p-4">
      <pre className="min-w-0 flex-1 overflow-x-auto font-mono text-sm leading-6">
        {lines.map((l) => (
          <div key={l}>
            <span className="text-faint select-none">$ </span>
            {l}
          </div>
        ))}
      </pre>
      <CopyButton text={lines.join("\n")} />
    </div>
  );
}
