import type { MessageHead } from "~/features/inbound/server/parse-mail";

export function MessagePeople({ head }: { head: MessageHead }) {
  const lines = [
    ["To", head.to],
    ["Cc", head.cc],
    ["Bcc", head.bcc],
  ] as const;
  return (
    <dl className="text-fg-muted text-caption flex flex-col">
      {lines
        .filter(([, people]) => people.length > 0)
        .map(([name, people]) => (
          <div key={name} className="flex gap-2">
            <dt className="text-fg-subtle">{name}</dt>
            <dd className="min-w-0 wrap-anywhere">
              {people
                .map((person) =>
                  person.name && person.name !== person.address
                    ? `${person.name} (${person.address})`
                    : person.address,
                )
                .join(", ")}
            </dd>
          </div>
        ))}
    </dl>
  );
}
