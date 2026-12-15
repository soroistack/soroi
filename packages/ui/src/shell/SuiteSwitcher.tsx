import type { SuiteAppId } from "@soroi/suite";
import type { KeyboardEvent } from "react";
import { useEffect, useRef, useState } from "react";
import { suiteLinks } from "@soroi/suite";

import { onOpenSuiteSwitcher } from "./open-switcher";
import { SwitcherOption } from "./SwitcherOption";

// ⌘K / Ctrl+K app switcher for apps that have no command palette of their own.
export function SuiteSwitcher({
  current,
  domain,
}: {
  current: SuiteAppId;
  domain: string;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    function onKeyDown(event: globalThis.KeyboardEvent) {
      // Plain ⌘K only: apps use ⌘⇧K and ⌘⌥K for their own commands.
      if (event.key.toLowerCase() !== "k" || !(event.metaKey || event.ctrlKey))
        return;
      if (event.shiftKey || event.altKey) return;
      event.preventDefault();
      setOpen((value) => !value);
    }
    window.addEventListener("keydown", onKeyDown);
    const stop = onOpenSuiteSwitcher(() => setOpen(true));
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      stop();
    };
  }, []);

  if (!open) return null;

  const needle = query.trim().toLowerCase();
  const links = suiteLinks(current, domain).filter((link) =>
    `${link.name} ${link.job}`.toLowerCase().includes(needle),
  );
  const index = Math.min(active, Math.max(links.length - 1, 0));

  function close() {
    setOpen(false);
    setQuery("");
    setActive(0);
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Escape") close();
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const step = event.key === "ArrowDown" ? 1 : -1;
      const next = (index + step + links.length) % Math.max(links.length, 1);
      setActive(next);
      if (links[next])
        document
          .getElementById(`soroi-switch-${links[next].id}`)
          ?.scrollIntoView({ block: "nearest" });
    }
    if (event.key === "Enter" && links[index])
      window.location.assign(links[index].href);
  }

  return (
    <div
      className="bg-scrim fixed inset-0 z-50 flex items-start justify-center px-4 pt-24 backdrop-blur-sm"
      onMouseDown={close}
    >
      <div
        role="dialog"
        aria-label="Switch app"
        onMouseDown={(event) => event.stopPropagation()}
        className="border-line-strong bg-surface shadow-menu animate-pop-in rounded-panel w-full max-w-lg overflow-hidden border"
      >
        <input
          ref={input}
          autoFocus
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setActive(0);
          }}
          onKeyDown={onKeyDown}
          role="combobox"
          aria-expanded="true"
          aria-controls="soroi-switch-list"
          aria-activedescendant={
            links[index] ? `soroi-switch-${links[index].id}` : undefined
          }
          placeholder="Switch to…"
          className="border-line text-fg placeholder:text-fg-subtle w-full border-b bg-transparent px-4 py-3.5 outline-none"
        />
        <ul
          id="soroi-switch-list"
          role="listbox"
          className="flex max-h-96 flex-col gap-0.5 overflow-y-auto p-2"
        >
          {links.map((link, i) => (
            <SwitcherOption
              key={link.id}
              link={link}
              active={i === index}
              onHover={() => setActive(i)}
            />
          ))}
          {links.length === 0 && (
            <li className="text-fg-subtle px-3 py-6 text-center text-sm">
              No app matches.
            </li>
          )}
        </ul>
      </div>
    </div>
  );
}
