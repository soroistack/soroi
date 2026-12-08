import { Copy } from "lucide-react";
import { copyText } from "~/features/sharing/clipboard";
import { accountUrl } from "~/platform/account-links";
import { Button } from "~/ui/Button";

// How boards get here: the person's own agent, connected to the Soroi MCP.
export function ConnectAgent() {
  const command = `claude mcp add --transport http --scope user soroi ${accountUrl("/mcp")}`;
  return (
    <section className="bg-surface rounded-panel flex flex-col gap-3 p-5">
      <h2 className="font-medium">Connect your agent</h2>
      <p className="text-fg-muted max-w-2xl text-sm">
        Boards come from your own agent over MCP. It designs the screens in
        React and Tailwind on your machine, then pushes the finished board here.
        Add the Soroi MCP to Claude Code, or to any agent that speaks MCP:
      </p>
      <div className="bg-raised rounded-control flex items-center gap-2 py-1.5 pr-1.5 pl-3">
        <code className="text-caption min-w-0 flex-1 truncate font-mono">
          {command}
        </code>
        <Button size="sm" onClick={() => copyText(command, "Command copied")}>
          <Copy />
          Copy
        </Button>
      </div>
      <a
        href={accountUrl("/agents")}
        className="text-accent text-sm hover:underline"
      >
        Choose what agents may do in Soroi Account
      </a>
    </section>
  );
}
