import { useSuspenseQuery } from "@tanstack/react-query";
import { ConnectClaudeSection } from "~/features/settings/components/ConnectClaudeSection";
import { TokensSection } from "~/features/settings/components/TokensSection";
import { useTRPC } from "~/platform/trpc-client";
import { panel } from "~/ui/panel";
import { SectionHeader } from "~/ui/SectionHeader";

const toolDocs = [
  ["link_app", "Link an app by domain and get its script tag"],
  ["list_apps", "List your apps with visitors this week"],
  ["get_snippet", "Get the script tag of a linked app"],
  ["update_app", "Rename an app, change its domain or tag"],
  ["get_overview", "All apps side by side, 14 days"],
  ["get_app_stats", "Pages, sources, countries and devices of one app"],
];

export function SettingsPage() {
  const trpc = useTRPC();
  const { data } = useSuspenseQuery(trpc.accessTokens.list.queryOptions());
  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6">
      <h1 className="font-display text-title font-medium tracking-tight">
        Settings
      </h1>
      <ConnectClaudeSection mcpUrl={data.mcpUrl} />
      <TokensSection tokens={data.tokens} />
      <section className={`${panel} p-5 sm:p-6`}>
        <SectionHeader
          title="What Claude can do"
          description="Claude cannot delete apps or visits."
        />
        <ul className="divide-line divide-y">
          {toolDocs.map(([name, text]) => (
            <li key={name} className="flex flex-wrap gap-x-4 gap-y-0.5 py-2">
              <code className="text-accent w-32 font-mono text-xs leading-5">
                {name}
              </code>
              <span className="text-fg-muted text-sm">{text}</span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
