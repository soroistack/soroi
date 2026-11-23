// PushTerminal shows a first push to this instance, with its real SSH address.
export function PushTerminal({ sshExample }: { sshExample: string }) {
  const host = sshExample.replace(/^ssh:\/\/git@/, "").replace(/^git@/, "");
  return (
    <div className="overflow-hidden rounded-xl border border-line-strong bg-term text-term-fg shadow-sm">
      <div className="flex gap-1.5 border-b border-white/10 px-4 py-3">
        <span className="size-2.5 rounded-full bg-white/15" />
        <span className="size-2.5 rounded-full bg-white/15" />
        <span className="size-2.5 rounded-full bg-white/15" />
      </div>
      <pre className="overflow-x-auto px-5 py-4 font-mono text-sm leading-7">
        <span className="text-term-prompt">~/project</span> git remote add origin {sshExample}
        {"\n"}
        <span className="text-term-prompt">~/project</span> git push -u origin main
        {"\n"}
        <span className="text-white/50">
          Enumerating objects: 24, done.{"\n"}
          Writing objects: 100% (24/24), 6.12 KiB, done.{"\n"}
          To {host}
        </span>
        {"\n"} * [new branch]      main -&gt; main
      </pre>
    </div>
  );
}
