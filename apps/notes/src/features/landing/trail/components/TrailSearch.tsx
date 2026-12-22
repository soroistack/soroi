import { useState } from "react";
import { FileText } from "lucide-react";
import { demoPages } from "~/features/landing/demo-pages";
import { docText } from "~/features/pages/doc";

const PAGES = demoPages.map((page) => ({
  title: page.title,
  text: docText(page.doc).replace(/\s+/g, " "),
}));

// The ⌘K search of the app over the demo pages. The visitor types in it.
export function TrailSearch() {
  const [query, setQuery] = useState("stove");
  const word = query.trim().toLowerCase();
  const rows = PAGES.filter(
    (page) =>
      page.title.toLowerCase().includes(word) ||
      page.text.toLowerCase().includes(word),
  );
  return (
    <div className="bg-raised/60 rounded-panel flex flex-col gap-3 p-4 sm:p-6">
      <input
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        aria-label="Search the demo pages"
        placeholder="Try salt, Liis or dill"
        className="bg-surface rounded-control placeholder:text-fg-subtle focus-visible:shadow-focus h-12 w-full px-4 text-lg outline-none"
      />
      <ul aria-live="polite" className="flex min-h-56 flex-col">
        {rows.slice(0, 4).map((page) => {
          const at = page.text.toLowerCase().indexOf(word);
          const start = at < 28 ? 0 : page.text.indexOf(" ", at - 28) + 1;
          return (
            <li key={page.title} className="flex items-start gap-3 px-2 py-2">
              <FileText className="text-fg-subtle mt-0.5 size-4 shrink-0" />
              <span className="flex min-w-0 flex-col">
                <span className="font-medium">{page.title}</span>
                <span className="text-fg-muted truncate text-sm">
                  {word === "" || at === -1 ? (
                    page.text
                  ) : (
                    <>
                      {page.text.slice(start, at)}
                      <mark className="bg-accent/20 text-fg rounded-sm">
                        {page.text.slice(at, at + word.length)}
                      </mark>
                      {page.text.slice(at + word.length)}
                    </>
                  )}
                </span>
              </span>
            </li>
          );
        })}
        {rows.length === 0 ? (
          <li className="text-fg-muted px-2 py-2">
            No page has “{query.trim()}” in it.
          </li>
        ) : null}
      </ul>
    </div>
  );
}
