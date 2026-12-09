import { useDatabaseHostingText } from "~/features/database-hosting/database-hosting-text";

export function StartSteps() {
  const text = useDatabaseHostingText().start;
  return (
    <section className="flex flex-col gap-8">
      <h2 className="font-display text-2xl font-medium tracking-tight">
        {text.title}
      </h2>
      <ol className="grid gap-8 sm:grid-cols-3 sm:gap-10">
        {text.steps.map(([title, body], index) => (
          <li key={title} className="flex flex-col gap-2">
            <span className="font-display text-ion text-3xl font-medium tabular-nums">
              {index + 1}
            </span>
            <span className="font-medium">{title}</span>
            <span className="text-fg-muted">{body}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}
