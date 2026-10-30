import { terminalLines } from "~/features/landing/claude-terminal-script";
import { ClaudeTerminal } from "~/features/landing/components/ClaudeTerminal";
import { Reveal } from "~/features/landing/components/Reveal";
import { SectionIntro } from "~/features/landing/components/SectionIntro";
import { agentSetupSnippets } from "~/features/mcp/mcp";
import { getBaseUrl } from "~/platform/base-url";
import { CopyButton } from "~/ui/CopyButton";

export function ClaudeSection() {
  const baseUrl = getBaseUrl();
  const snippets = agentSetupSnippets(baseUrl);

  return (
    <section
      aria-labelledby="claude-heading"
      className="grid grid-cols-[minmax(0,1fr)] items-center gap-10 py-20 sm:py-28 lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)] lg:gap-14"
    >
      <Reveal className="flex flex-col gap-6">
        <SectionIntro id="claude-heading" title="Use it from Claude">
          <p>
            Orbit is also a remote MCP server. Claude Code and Claude Desktop
            plan the same launches with the same prices. Anything that costs
            money waits for you to approve it in Orbit.
          </p>
        </SectionIntro>
        <div className="flex flex-col gap-2">
          <div className="border-line-strong bg-canvas/70 rounded-control flex items-center gap-2 border py-1.5 pr-1.5 pl-3">
            <code className="text-fg min-w-0 flex-1 overflow-x-auto font-mono text-[0.8125rem] whitespace-nowrap">
              <span aria-hidden className="text-fg-subtle select-none">
                ${" "}
              </span>
              {snippets.claudeCode}
            </code>
            <CopyButton
              value={snippets.claudeCode}
              label="Claude Code command"
            />
          </div>
          <p className="text-fg-subtle text-sm">
            Then run <code className="text-fg-muted font-mono">/mcp</code> in
            Claude Code to sign in. In Claude Desktop, add a custom connector
            with <span className="text-fg-muted font-mono">{snippets.url}</span>
            .
          </p>
        </div>
      </Reveal>
      <figure className="flex flex-col gap-3">
        <div aria-hidden>
          <ClaudeTerminal lines={terminalLines(baseUrl)} />
        </div>
        <figcaption className="sr-only">
          Claude Code calls Orbit's setup_project tool. Orbit answers with a
          plan and a link that needs approval. You approve the plan in Orbit,
          then Claude runs it and the app goes live.
        </figcaption>
      </figure>
    </section>
  );
}
