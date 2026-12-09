import { useDatabaseHostingText } from "~/features/database-hosting/database-hosting-text";

export function ConnectionAnatomy() {
  const text = useDatabaseHostingText();
  return (
    <figure className="bg-surface-solid rounded-panel px-5 py-8 sm:px-10 sm:py-12">
      <figcaption className="text-fg-subtle mb-6 text-sm">
        {text.hero.anatomyLabel}
      </figcaption>
      <p className="flex flex-wrap items-start gap-y-5 font-mono text-lg leading-none sm:text-2xl xl:text-3xl xl:tracking-tight">
        {text.anatomy.map(({ part, note }) => (
          <span key={part} className="inline-flex flex-col gap-3">
            <span className={note ? "text-fg" : "text-fg-subtle"}>{part}</span>
            {note ? (
              <span className="text-fg-muted flex w-0 min-w-full flex-col gap-2 font-sans text-xs leading-tight sm:text-sm">
                <span aria-hidden className="bg-ion mr-2 h-0.5" />
                {note}
              </span>
            ) : null}
          </span>
        ))}
      </p>
    </figure>
  );
}
