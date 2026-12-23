import { CopyBlock } from "~/features/database-hosting/components/CopyBlock";
import { databaseHostingText } from "~/features/database-hosting/database-hosting-text";

export function AgentSetup({ mcpCommand }: { mcpCommand: string }) {
  const text = databaseHostingText.agent;
  return (
    <section
      id="agent"
      className="grid scroll-mt-24 items-start gap-8 lg:grid-cols-3 lg:gap-16"
    >
      <div className="flex flex-col gap-3">
        <h2 className="font-display text-2xl font-medium tracking-tight">
          {text.title}
        </h2>
        <p className="text-fg-muted">{text.text}</p>
        <p className="text-fg-muted">{text.password}</p>
      </div>
      <div className="flex min-w-0 flex-col gap-6 lg:col-span-2">
        <CopyBlock
          label={text.addLabel}
          value={mcpCommand}
          copyLabel={databaseHostingText.copy.command}
        />
        <CopyBlock
          label={text.promptLabel}
          value={text.prompt}
          copyLabel={databaseHostingText.copy.prompt}
        />
        <div className="flex flex-col gap-2">
          <span className="text-fg-muted text-sm">{text.toolsLabel}</span>
          <ul className="text-fg-muted flex flex-wrap gap-x-5 gap-y-1 font-mono text-sm">
            {text.tools.map((tool) => (
              <li key={tool}>{tool}</li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
