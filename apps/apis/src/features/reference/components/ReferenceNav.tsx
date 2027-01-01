import type { ReactNode } from "react";
import type { Outline } from "~/features/api-doc/outline";
import type { ReferenceBase } from "~/features/reference/reference-base";
import { useEffect, useRef, useState } from "react";
import { cn, inputClasses, Kbd } from "@soroi/ui";
import { Search } from "lucide-react";
import { NavItem } from "~/features/reference/components/NavItem";

export function ReferenceNav({
  base,
  outline,
  top,
  onNavigate,
}: {
  base: ReferenceBase;
  outline: Outline;
  top?: ReactNode;
  onNavigate: () => void;
}) {
  const [text, setText] = useState("");
  const input = useRef<HTMLInputElement>(null);

  // effect: a shortcut for the whole page needs a window listener.
  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      const typing = (event.target as HTMLElement).closest(
        "input, textarea, select, [contenteditable]",
      );
      if (event.key !== "/" || typing || event.metaKey || event.ctrlKey) return;
      event.preventDefault();
      input.current?.focus();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const words = text.toLowerCase().split(/\s+/).filter(Boolean);
  const matches = (...parts: (string | undefined)[]) => {
    const all = parts.join(" ").toLowerCase();
    return words.every((word) => all.includes(word));
  };
  const flows = outline.flows.filter((flow) => matches(flow.name, flow.about));
  const groups = outline.groups
    .map((group) => ({
      name: group.name,
      endpoints: group.endpoints.filter((item) =>
        matches(item.key, item.name, item.about, group.name),
      ),
    }))
    .filter((group) => group.endpoints.length > 0);

  function navigate() {
    setText("");
    onNavigate();
  }

  return (
    <nav aria-label="API" className="flex flex-col gap-6 px-4 py-5 lg:py-8">
      <label className="relative flex items-center">
        <span className="sr-only">Search the API</span>
        <Search className="text-fg-subtle pointer-events-none absolute left-3 size-4" />
        <input
          ref={input}
          type="search"
          value={text}
          onChange={(event) => setText(event.target.value)}
          onKeyDown={(event) => {
            if (event.key !== "Escape") return;
            setText("");
            event.currentTarget.blur();
          }}
          placeholder="Search"
          className={cn(
            inputClasses,
            "peer h-10 pl-9 [&::-webkit-search-cancel-button]:appearance-none",
          )}
        />
        <span className="pointer-events-none absolute right-2.5 peer-focus:hidden max-lg:hidden">
          <Kbd>/</Kbd>
        </span>
      </label>
      {words.length === 0 ? (
        <ul className="flex flex-col">
          <NavItem base={base} to={{ page: "overview" }} onNavigate={navigate}>
            Overview
          </NavItem>
          {top}
        </ul>
      ) : null}
      {flows.length > 0 ? (
        <section className="flex flex-col gap-1">
          <h2 className="text-fg-subtle text-caption px-3 font-medium">
            Guides
          </h2>
          <ul>
            {flows.map((flow) => (
              <NavItem
                key={flow.id}
                base={base}
                to={{ page: "guide", id: flow.id }}
                onNavigate={navigate}
              >
                {flow.name}
              </NavItem>
            ))}
          </ul>
        </section>
      ) : null}
      {groups.map((group) => (
        <section key={group.name} className="flex flex-col gap-1">
          <h2 className="text-fg-subtle text-caption px-3 font-medium">
            {group.name}
          </h2>
          <ul>
            {group.endpoints.map((item) => (
              <NavItem
                key={item.key}
                base={base}
                to={{ page: "endpoint", slug: item.slug }}
                method={item.method}
                onNavigate={navigate}
              >
                {item.name ?? item.path}
              </NavItem>
            ))}
          </ul>
        </section>
      ))}
      {words.length > 0 && flows.length + groups.length === 0 ? (
        <p className="text-fg-muted px-3 text-sm">Nothing matches.</p>
      ) : null}
    </nav>
  );
}
