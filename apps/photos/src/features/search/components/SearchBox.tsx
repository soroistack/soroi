import { useEffect, useRef, useState } from "react";
import {
  cn,
  focusFindField,
  inputClasses,
  Kbd,
  useFindShortcut,
} from "@soroi/ui";
import { useNavigate, useSearch } from "@tanstack/react-router";
import { Search } from "lucide-react";

// "/" and Ctrl+F focus the box from anywhere, like most photo and mail apps.
export function SearchBox() {
  const navigate = useNavigate();
  const current = (useSearch({ strict: false }) as { q?: string }).q ?? "";
  const [text, setText] = useState(current);
  const input = useRef<HTMLInputElement>(null);
  useFindShortcut(() => focusFindField(input.current));

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      const target = event.target as HTMLElement | null;
      if (
        event.key !== "/" ||
        target?.closest("input, textarea, [contenteditable]")
      )
        return;
      event.preventDefault();
      input.current?.focus();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <form
      role="search"
      className="relative hidden md:block"
      onSubmit={(event) => {
        event.preventDefault();
        void navigate({ to: "/search", search: { q: text.trim() } });
        input.current?.blur();
      }}
    >
      <Search className="text-fg-subtle pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2" />
      <input
        ref={input}
        value={text}
        onChange={(event) => setText(event.target.value)}
        placeholder="Search your photos"
        aria-label="Search your photos"
        className={cn(inputClasses, "h-8 w-56 pr-8 pl-8 lg:w-72")}
      />
      <Kbd className="absolute top-1/2 right-1.5 -translate-y-1/2">/</Kbd>
    </form>
  );
}
