import { useState } from "react";
import { api } from "../app/api";
import { Button } from "../ui/Button";
import { CopyButton } from "../ui/CopyButton";
import { FormError } from "../ui/FormError";
import { panel } from "../ui/panel";
import { SectionHeader } from "../ui/SectionHeader";
import { useAction } from "../ui/useAction";

type Props = { baseUrl: string; pgitAvailable: boolean; platform: string; sourceUrl: string };

const examples = [
  ["pgit repo list", "your repositories"],
  ["pgit mr create --title \"Fix login\"", "open a merge request from the current branch"],
  ["pgit pipeline list", "pipelines of the repository you are in"],
  ["pgit job log 12 --follow", "follow a job log until it ends"],
];

function Block({ text }: { text: string }) {
  return (
    <div className="flex items-start gap-2 rounded-control border border-line bg-raised/50 p-3">
      <pre className="min-w-0 flex-1 overflow-x-auto font-mono text-xs leading-6">{text}</pre>
      <CopyButton text={text} />
    </div>
  );
}

// CliMcpSection explains how to use PlainGit from AI agents and from the terminal, with a fresh token filled in.
export function CliMcpSection({ baseUrl, pgitAvailable, platform, sourceUrl }: Props) {
  const [token, setToken] = useState("");
  const create = useAction(async () => {
    const res = await api<{ token: string }>("POST", "/api/tokens", { name: "MCP & CLI" });
    setToken(res.token);
  });
  const t = token || "pgt_YOUR_TOKEN";
  const install = pgitAvailable
    ? `curl -fLo pgit ${baseUrl}/download/pgit\nchmod +x pgit\nsudo mv pgit /usr/local/bin/`
    : sourceUrl
      ? `git clone ${sourceUrl} plaingit\ncargo install --path plaingit/pgit`
      : "# In a checkout of the PlainGit source:\ncargo install --path pgit";
  const mcpJson = JSON.stringify({ mcpServers: { plaingit: { type: "http", url: `${baseUrl}/mcp`, headers: { Authorization: `Bearer ${t}` } } } }, null, 2);

  return (
    <div className="space-y-10">
      <section>
        <SectionHeader title="Access token" description="MCP and the CLI use an access token. Make one here; it is shown once and fills in the commands below." />
        <div className={`${panel} flex flex-wrap items-center gap-3 p-4 sm:p-5`}>
          {token ? (
            <>
              <code className="min-w-0 flex-1 truncate font-mono text-xs">{token}</code>
              <CopyButton text={token} label="Copy token" />
              <span className="w-full text-caption text-fg-subtle">Copy it now. You can remove it later in Access tokens.</span>
            </>
          ) : (
            <Button variant="primary" onClick={() => create.run()} disabled={create.busy}>
              Create a token for MCP and the CLI
            </Button>
          )}
          <FormError message={create.error} />
        </div>
      </section>

      <section className="space-y-4">
        <SectionHeader
          title="MCP"
          description="Let AI agents read code, open and merge merge requests, and read pipeline logs. The server speaks MCP over HTTP at /mcp."
        />
        <p className="text-sm text-fg-muted">Claude Code:</p>
        <Block text={`claude mcp add --transport http plaingit ${baseUrl}/mcp --header "Authorization: Bearer ${t}"`} />
        <p className="text-sm text-fg-muted">Other MCP clients, like Cursor:</p>
        <Block text={mcpJson} />
      </section>
      <section className="space-y-4">
        <SectionHeader title="CLI" description="pgit works like gh: repositories, merge requests, pipelines and job logs from your terminal." />
        <p className="text-sm text-fg-muted">{pgitAvailable ? `Download it for ${platform}:` : "This server does not offer a pgit download. Build it from source with Rust:"}</p>
        <Block text={install} />
        <p className="text-sm text-fg-muted">Log in once:</p>
        <Block text={`pgit login --url ${baseUrl} --token ${t}`} />
        <ul className={`${panel} divide-y divide-line`}>
          {examples.map(([cmd, what]) => (
            <li key={cmd} className="grid gap-1 px-4 py-2.5 sm:grid-cols-[22rem_1fr] sm:gap-4 sm:px-5">
              <code className="font-mono text-xs text-fg">{cmd}</code>
              <span className="text-caption text-fg-muted">{what}</span>
            </li>
          ))}
        </ul>
      </section>

    </div>
  );
}
