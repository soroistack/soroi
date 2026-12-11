import { databaseHostingText } from "~/features/database-hosting/database-hosting-text";

export function IncludedList() {
  return (
    <dl className="divide-line border-line divide-y border-y">
      {databaseHostingText.included.items.map(([name, text]) => (
        <div key={name} className="grid gap-1 py-4 sm:grid-cols-4 sm:gap-6">
          <dt className="font-medium">{name}</dt>
          <dd className="text-fg-muted sm:col-span-3">{text}</dd>
        </div>
      ))}
    </dl>
  );
}
