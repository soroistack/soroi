import type { ReactNode } from "react";
import { Link } from "~/ui/Link";

const tabs = [
  { id: "keys", label: "SSH keys" },
  { id: "tokens", label: "Access tokens" },
  { id: "workspaces", label: "Workspaces" },
  { id: "integrations", label: "Integrations" },
  { id: "appearance", label: "Appearance" },
  { id: "runners", label: "Runners" },
  { id: "cli", label: "MCP & CLI" },
  { id: "account", label: "Account" },
] as const;

export type SettingsTab = (typeof tabs)[number]["id"];

export function SettingsLayout({
  tab,
  children,
}: {
  tab: SettingsTab;
  children: ReactNode;
}) {
  return (
    <div>
      <h1 className="font-display sm:text-title mb-6 text-2xl font-medium tracking-tight sm:mb-8">
        Settings
      </h1>
      <div className="grid gap-6 md:grid-cols-[13rem_1fr] md:gap-10">
        <nav className="-mx-4 flex [scrollbar-width:none] gap-1 overflow-x-auto px-4 md:mx-0 md:flex-col md:px-0">
          {tabs.map((t) => (
            <Link
              key={t.id}
              href={`/settings/${t.id}`}
              aria-current={tab === t.id ? "page" : undefined}
              className={`rounded-control relative flex h-9 shrink-0 items-center border px-3 text-sm whitespace-nowrap transition-colors ${tab === t.id ? "border-line-strong bg-raised/70 text-fg" : "text-fg-muted hover:bg-raised/50 hover:text-fg border-transparent"}`}
            >
              {tab === t.id && (
                <span className="bg-accent shadow-glow-accent absolute top-1/2 -left-px hidden h-4 w-0.5 -translate-y-1/2 rounded-full md:block" />
              )}
              {t.label}
            </Link>
          ))}
        </nav>
        <div className="min-w-0">{children}</div>
      </div>
    </div>
  );
}
