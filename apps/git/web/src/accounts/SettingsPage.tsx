import type { PageOf } from "../app/types";
import { Link } from "../ui/Link";
import { AccountSection } from "./AccountSection";
import { AppearanceSection } from "./AppearanceSection";
import { CliMcpSection } from "./CliMcpSection";
import { IntegrationsSection } from "./IntegrationsSection";
import { WorkspacesSection } from "./WorkspacesSection";
import { RunnersView } from "../runners/RunnersView";
import { SSHKeysSection } from "./SSHKeysSection";
import { TokensSection } from "./TokensSection";

const allTabs = [
  { id: "keys", label: "SSH keys", admin: false },
  { id: "tokens", label: "Access tokens", admin: false },
  { id: "workspaces", label: "Workspaces", admin: false },
  { id: "integrations", label: "Integrations", admin: false },
  { id: "appearance", label: "Appearance", admin: false },
  { id: "runners", label: "Runners", admin: false },
  { id: "cli", label: "MCP & CLI", admin: false },
  { id: "account", label: "Account", admin: false },
] as const;

export function SettingsPage({ page }: { page: PageOf<"settings"> }) {
  const { tab } = page.data;
  const tabs = allTabs.filter((t) => !t.admin || page.viewer?.isAdmin);
  return (
    <div>
      <h1 className="mb-6 font-display text-2xl font-medium tracking-tight sm:mb-8 sm:text-title">Settings</h1>
      <div className="grid gap-6 md:grid-cols-[13rem_1fr] md:gap-10">
        <nav className="-mx-4 flex gap-1 overflow-x-auto px-4 [scrollbar-width:none] md:mx-0 md:flex-col md:px-0">
          {tabs.map((t) => (
            <Link
              key={t.id}
              href={`/settings/${t.id}`}
              aria-current={tab === t.id ? "page" : undefined}
              className={`relative flex h-9 shrink-0 items-center rounded-control border px-3 text-sm whitespace-nowrap transition-colors ${tab === t.id ? "border-line-strong bg-raised/70 text-fg" : "border-transparent text-fg-muted hover:bg-raised/50 hover:text-fg"}`}
            >
              {tab === t.id && <span className="absolute top-1/2 -left-px hidden h-4 w-0.5 -translate-y-1/2 rounded-full bg-accent shadow-glow-accent md:block" />}
              {t.label}
            </Link>
          ))}
        </nav>
        <div className="min-w-0">
          {tab === "keys" && <SSHKeysSection keys={page.data.keys ?? []} />}
          {tab === "tokens" && <TokensSection tokens={page.data.tokens ?? []} />}
          {tab === "appearance" && <AppearanceSection theme={page.data.theme ?? "system"} />}
          {tab === "workspaces" && <WorkspacesSection workspaces={page.data.workspaces ?? []} />}
          {tab === "integrations" && <IntegrationsSection integrations={page.data.integrations ?? []} />}
          {tab === "runners" && page.data.runners && <RunnersView view={page.data.runners} />}
          {tab === "cli" && <CliMcpSection baseUrl={page.data.baseUrl ?? ""} pgitAvailable={!!page.data.pgitAvailable} platform={page.data.platform ?? ""} sourceUrl={page.data.sourceUrl ?? ""} />}
          {tab === "account" && page.data.user && <AccountSection user={page.data.user} />}
        </div>
      </div>
    </div>
  );
}
