import { useRef, useState } from "react";
import { cn, focusFindField, inputClasses, useFindShortcut } from "@soroi/ui";
import { useNavigate, useParams, useSearch } from "@tanstack/react-router";
import { Search } from "lucide-react";

export function SearchBox() {
  const search = useSearch({ from: "/_app/mail" });
  const navigate = useNavigate();
  const open = useParams({ strict: false }).threadId !== undefined;
  const [text, setText] = useState(search.q ?? "");
  const field = useRef<HTMLInputElement>(null);
  // An open thread keeps the browser find bar for its messages.
  useFindShortcut(() => focusFindField(field.current), !open);
  const go = (q: string) => navigate({ to: "/mail", search: q ? { q } : {} });
  return (
    <form
      role="search"
      onSubmit={(event) => {
        event.preventDefault();
        void go(text.trim());
      }}
      className="relative"
    >
      <Search className="text-fg-subtle pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2" />
      <input
        ref={field}
        type="search"
        value={text}
        onChange={(event) => {
          setText(event.target.value);
          if (!event.target.value && search.q) void go("");
        }}
        placeholder="Search, or from:liis has:attachment"
        aria-label="Search mail"
        className={cn(inputClasses, "h-9 pl-9")}
      />
    </form>
  );
}
