import type { KeyboardEvent } from "react";
import { useRef, useState } from "react";
import { Search } from "lucide-react";
import { readyApps, soonApps } from "~/features/catalog/apps";
import { revealAppCard } from "~/features/catalog/reveal-app-card";
import { SwitcherRow } from "~/features/switcher/components/SwitcherRow";
import { useSwitcherHotkey } from "~/features/switcher/use-switcher-hotkey";
import { Kbd } from "~/ui/Kbd";

const apps = [...readyApps, ...soonApps];

export function AppSwitcher() {
  const input = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  useSwitcherHotkey(input);

  const needle = query.trim().toLowerCase();
  const matches = apps.filter((app) =>
    `${app.name} ${app.job}`.toLowerCase().includes(needle),
  );
  const current = Math.min(active, Math.max(matches.length - 1, 0));

  function pick(index: number) {
    const app = matches[index];
    if (app) revealAppCard(app.id);
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const step = event.key === "ArrowDown" ? 1 : -1;
      setActive(
        (current + step + matches.length) % Math.max(matches.length, 1),
      );
    } else if (event.key === "Enter") {
      event.preventDefault();
      pick(current);
    } else if (event.key === "Escape") {
      setQuery("");
      input.current?.blur();
    }
  }

  return (
    <div className="rounded-panel border-line-strong bg-surface shadow-menu flex flex-col overflow-hidden border">
      <label className="border-line flex items-center gap-3 border-b px-4 py-3">
        <Search className="text-fg-subtle size-4 shrink-0" />
        <input
          ref={input}
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setActive(0);
          }}
          onKeyDown={onKeyDown}
          role="combobox"
          aria-expanded="true"
          aria-controls="switcher-list"
          aria-activedescendant={
            matches[current] ? `switch-${matches[current].id}` : undefined
          }
          aria-label="Switch app"
          placeholder="Switch to…"
          className="placeholder:text-fg-subtle min-w-0 flex-1 bg-transparent outline-none"
        />
        <span className="flex gap-1">
          <Kbd>⌘</Kbd>
          <Kbd>K</Kbd>
        </span>
      </label>
      <ul
        id="switcher-list"
        role="listbox"
        className="flex h-96 flex-col gap-0.5 overflow-y-auto p-2"
      >
        {matches.map((app, index) => (
          <SwitcherRow
            key={app.id}
            id={`switch-${app.id}`}
            app={app}
            active={index === current}
            onPick={() => pick(index)}
            onHover={() => setActive(index)}
          />
        ))}
        {matches.length === 0 && (
          <li className="text-fg-subtle px-2.5 py-6 text-center text-sm">
            No app called “{query}”. Yet.
          </li>
        )}
      </ul>
    </div>
  );
}
