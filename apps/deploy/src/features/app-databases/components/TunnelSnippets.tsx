import { CommandSnippet } from "~/ui/CommandSnippet";

interface TunnelSnippetsProps {
  snippets: { ssh: string; psql: string; url: string };
}

// Postgres listens only inside the server. An SSH tunnel brings it to localhost:15432.
export function TunnelSnippets({ snippets }: TunnelSnippetsProps) {
  return (
    <div className="flex flex-col gap-3">
      <CommandSnippet
        label="1. Open the tunnel (keep it running)"
        code={snippets.ssh}
      />
      <CommandSnippet
        label="2. Connect with psql in another terminal"
        code={snippets.psql}
      />
      <CommandSnippet
        label="Or connect dbee in Neovim to this URL"
        code={snippets.url}
      />
    </div>
  );
}
