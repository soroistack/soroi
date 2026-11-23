// PushTerminal shows a first push to this instance, with its real SSH address.
export function PushTerminal({ sshExample }: { sshExample: string }) {
  const host = sshExample.replace(/^ssh:\/\/git@/, "").replace(/^git@/, "");
  return (
    <div className="overflow-hidden rounded-panel border border-term-line bg-term text-term-fg shadow-menu">
      <div className="flex items-center gap-2 border-b border-term-line px-5 py-3 font-mono text-xs text-term-muted">
        <span className="size-1.5 rounded-full bg-term-prompt shadow-glow-accent" />
        ~/project
      </div>
      <pre className="overflow-x-auto px-5 py-4 font-mono text-caption leading-7">
        <span className="text-term-prompt">$</span> git remote add origin {sshExample}
        {"\n"}
        <span className="text-term-prompt">$</span> git push -u origin main
        {"\n"}
        <span className="text-term-muted">
          Enumerating objects: 24, done.{"\n"}
          Writing objects: 100% (24/24), 6.12 KiB, done.{"\n"}
          To {host}
        </span>
        {"\n"} * [new branch]      main -&gt; main
      </pre>
    </div>
  );
}
