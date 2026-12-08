import { DESKTOP_URL } from "@soroi/suite";
import { ArrowRight } from "lucide-react";

const MORE = [
  {
    name: "Soroi Desktop",
    job: "20 desktop apps for Linux and macOS",
    summary:
      "A launcher, file browser, status bar, lock screen and more. Free, open source, no account.",
    command: "yay -S soroi-setup-bin && soroi-setup",
    href: DESKTOP_URL,
    link: "desktop.soroi.dev",
  },
  {
    name: "Soroi Auth",
    job: "Login for any TypeScript server",
    summary:
      "The package behind every Soroi login: passwords, Google, two-factor, workspaces, API tokens and MCP sign-in. MIT license.",
    command: "bun add @soroi/auth",
    href: "https://auth.soroi.dev",
    link: "Read the docs",
  },
];

export function MoreSection() {
  return (
    <section id="open-source" className="flex scroll-mt-24 flex-col gap-8">
      <div className="flex max-w-2xl flex-col gap-3">
        <h2 className="font-display text-title font-medium tracking-tight">
          Open source
        </h2>
        <p className="text-fg-muted">
          Use these on their own, for free. The web apps are open source too,
          and you can{" "}
          <a
            href="https://github.com/soroistack/soroi/tree/main/ops/self-host"
            className="hover:text-fg underline underline-offset-2"
          >
            run them on your own server
          </a>
          .
        </p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        {MORE.map((item) => (
          <article
            key={item.name}
            className="rounded-panel border-line bg-surface shadow-highlight flex min-w-0 flex-col gap-4 border p-6"
          >
            <div>
              <h3 className="font-medium">{item.name}</h3>
              <p className="text-fg-subtle text-sm">{item.job}</p>
            </div>
            <p className="text-fg-muted text-sm leading-6">{item.summary}</p>
            <code className="rounded-control border-line bg-raised mt-auto overflow-x-auto border px-3 py-2 font-mono text-sm whitespace-nowrap">
              {item.command}
            </code>
            <a
              href={item.href}
              className="text-fg-muted hover:text-fg flex items-center gap-1.5 text-sm"
            >
              {item.link}
              <ArrowRight className="size-4" />
            </a>
          </article>
        ))}
      </div>
    </section>
  );
}
