import { CopyButton } from "~/ui/CopyButton";

interface TunnelSnippetsProps {
  snippets: { ssh: string; psql: string };
}

function Snippet({ label, code }: { label: string; code: string }) {
  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-fg-muted text-[0.8125rem]">{label}</span>
      <div className="border-line bg-raised/40 rounded-control relative border">
        <pre className="text-fg px-3 py-2.5 pr-11 font-mono text-[0.8125rem] leading-relaxed break-all whitespace-pre-wrap">
          {code}
        </pre>
        <CopyButton
          value={code}
          label={`${label} command`}
          className="absolute top-2 right-2"
        />
      </div>
    </div>
  );
}

// Postgres listens only inside the server. An SSH tunnel brings it to localhost:15432.
export function TunnelSnippets({ snippets }: TunnelSnippetsProps) {
  return (
    <div className="flex flex-col gap-3">
      <Snippet
        label="1. Open the tunnel (keep it running)"
        code={snippets.ssh}
      />
      <Snippet label="2. Connect in another terminal" code={snippets.psql} />
    </div>
  );
}
