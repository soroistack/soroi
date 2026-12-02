import type { RedirectTarget } from "@soroi/auth";

export function ConsentRedirect({ redirect }: { redirect: RedirectTarget }) {
  const label = <span className="text-fg font-mono">{redirect.label}</span>;
  if (redirect.kind === "loopback")
    return <>a program on your computer ({label})</>;
  if (redirect.kind === "app") return <>an installed app ({label})</>;
  return <>the website {label}</>;
}
