import type { PageOf } from "../app/types";
import { Link } from "../ui/Link";
import { AccountSection } from "./AccountSection";
import { AppearanceSection } from "./AppearanceSection";
import { SSHKeysSection } from "./SSHKeysSection";
import { TokensSection } from "./TokensSection";

const tabs = [
  { id: "keys", label: "SSH keys" },
  { id: "tokens", label: "Access tokens" },
  { id: "appearance", label: "Appearance" },
  { id: "account", label: "Account" },
] as const;

export function SettingsPage({ page }: { page: PageOf<"settings"> }) {
  const { tab } = page.data;
  return (
    <div className="grid gap-8 md:grid-cols-[12rem_1fr]">
      <nav className="flex gap-1 md:flex-col">
        {tabs.map((t) => (
          <Link
            key={t.id}
            href={`/settings/${t.id}`}
            className={`flex h-8 items-center rounded-md px-2.5 text-sm ${tab === t.id ? "bg-hover font-medium text-fg" : "text-muted hover:bg-hover hover:text-fg"}`}
          >
            {t.label}
          </Link>
        ))}
      </nav>
      <div className="min-w-0">
        {tab === "keys" && <SSHKeysSection keys={page.data.keys ?? []} />}
        {tab === "tokens" && <TokensSection tokens={page.data.tokens ?? []} />}
        {tab === "appearance" && <AppearanceSection theme={page.data.theme ?? "system"} />}
        {tab === "account" && page.data.user && <AccountSection user={page.data.user} />}
      </div>
    </div>
  );
}
