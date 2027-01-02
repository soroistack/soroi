import { useState } from "react";
import { noAutofill } from "@soroi/ui";
import { Search } from "lucide-react";
import { OLD_MAIL } from "~/features/landing/old-mail";

const EXAMPLES = ["ferry", "helgi", "juice"];
const SHOWN = 6;

export function OldMailDemo() {
  const [query, setQuery] = useState("ferry");
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const found = OLD_MAIL.filter((mail) => {
    const text = `${mail.from} ${mail.subject} ${mail.year}`.toLowerCase();
    return words.every((word) => text.includes(word));
  });
  return (
    <div className="flex flex-col gap-4">
      <label className="bg-raised/70 focus-within:bg-accent/12 rounded-control flex h-12 items-center gap-3 px-4 transition-colors duration-150">
        <Search className="text-fg-subtle size-5 shrink-0" />
        <input
          {...noAutofill}
          type="search"
          aria-label="Search the old mail"
          placeholder="Search"
          value={query}
          maxLength={60}
          onChange={(event) => setQuery(event.target.value)}
          className="w-full min-w-0 text-lg outline-none"
        />
      </label>
      <p className="text-fg-muted flex flex-wrap items-center gap-2">
        Try
        {EXAMPLES.map((word) => (
          <button
            key={word}
            type="button"
            onClick={() => setQuery(word)}
            className="bg-accent/12 text-accent hover:bg-accent/20 rounded-control h-9 cursor-pointer px-3 font-medium transition-colors duration-150"
          >
            {word}
          </button>
        ))}
      </p>
      <ol aria-live="polite" className="mail-old flex flex-col">
        {found.slice(0, SHOWN).map((mail) => (
          <li
            key={`${mail.year}-${mail.subject}`}
            className="flex min-h-11 flex-wrap items-center gap-x-4 py-1.5"
          >
            <span className="text-accent w-11 font-mono text-sm">
              {mail.year}
            </span>
            <span className="text-fg-muted w-40 truncate">{mail.from}</span>
            <span className="min-w-0 truncate max-sm:w-full max-sm:pl-15">
              {mail.subject}
            </span>
          </li>
        ))}
        {found.length === 0 && (
          <li className="text-fg-muted py-3">
            Nothing in this small mailbox. Try another word.
          </li>
        )}
      </ol>
    </div>
  );
}
