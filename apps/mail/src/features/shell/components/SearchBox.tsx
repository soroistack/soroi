import { useState } from "react";
import { cn } from "@soroi/ui";
import { useNavigate, useSearch } from "@tanstack/react-router";
import { Search } from "lucide-react";
import { boxName } from "~/features/mailbox/box-name";
import { useBox } from "~/features/mailbox/components/use-box";
import { fieldLook, noAutofill } from "~/features/shell/look";
import { focusPage } from "~/features/shortcuts/bindings";
import { KeyHint } from "~/features/shortcuts/components/KeyHint";

export function SearchBox({ className }: { className?: string }) {
  const { q = "" } = useSearch({ strict: false });
  const box = useBox();
  const navigate = useNavigate();
  const [text, setText] = useState(q);
  const [shown, setShown] = useState(q);
  if (shown !== q) {
    setShown(q);
    setText(q);
  }
  return (
    <form
      role="search"
      className={cn("relative", className)}
      onSubmit={(event) => {
        event.preventDefault();
        focusPage();
        void navigate({
          to: "/mail/$box",
          params: { box: boxName(box) },
          search: text.trim() ? { q: text.trim() } : {},
        });
      }}
    >
      <Search className="text-fg-subtle pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2" />
      <input
        {...noAutofill}
        type="search"
        value={text}
        onChange={(event) => setText(event.target.value)}
        placeholder="Search"
        title="Words, or from:liis subject:arve label:kool has:attachment after:2026-01-31"
        aria-label="Search mail"
        maxLength={300}
        className={cn(
          fieldLook,
          "peer h-8 pr-7 pl-9 [&::-webkit-search-cancel-button]:hidden",
        )}
      />
      <KeyHint
        id="search"
        className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 peer-focus:opacity-0"
      />
    </form>
  );
}
