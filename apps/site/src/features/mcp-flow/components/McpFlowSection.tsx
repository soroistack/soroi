import { brand } from "~/features/brand/brand";
import { CopyCommand } from "~/features/mcp-flow/components/CopyCommand";
import { McpStage } from "~/features/mcp-flow/components/McpStage";

export function McpFlowSection() {
  return (
    <section id="mcp" className="flex scroll-mt-24 flex-col gap-8">
      <div className="grid gap-6 lg:grid-cols-2 lg:items-end lg:gap-16">
        <div className="flex flex-col gap-3">
          <h2 className="font-display text-title font-medium tracking-tight">
            Say what you want. Your agent does the rest.
          </h2>
          <p className="text-fg-muted">
            Connect Claude Code or any MCP client to Soroi one time. From then
            on one sentence is enough: it starts your timer, plans in Notes,
            draws the screen, files the issues, opens the merge request, stores
            the keys, deploys the site, makes the ads and fixes the first error.
          </p>
        </div>
        <div className="flex min-w-0 flex-col gap-2">
          <CopyCommand
            command={`claude mcp add --transport http soroi https://account.${brand.domain}/mcp`}
          />
          <p className="text-fg-subtle text-sm">
            You choose per workspace and per app what the agent may read or
            change.
          </p>
        </div>
      </div>
      <McpStage />
    </section>
  );
}
