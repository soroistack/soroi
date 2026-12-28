import type { Case } from "~/features/api-doc/api-doc";
import { StatusLine } from "~/features/reference/components/StatusLine";

export function CaseItem({ item }: { item: Case }) {
  const params = Object.entries(item.params ?? {});
  const same = params.length === 0 && item.body === undefined;
  return (
    <li className="flex flex-col gap-1 py-3">
      <p className="flex flex-wrap items-baseline justify-between gap-x-4">
        <span className="text-sm font-medium">{item.name ?? "A case"}</span>
        <StatusLine status={item.expect} />
      </p>
      {same || item.auth === false ? (
        <p className="text-fg-muted text-caption">
          {same ? "Sends the examples" : "Sends this"}
          {item.auth === false ? ", without sign-in" : ""}
        </p>
      ) : null}
      {params.map(([name, value]) => (
        <code
          key={name}
          className="text-fg-muted font-mono text-xs wrap-anywhere"
        >
          {name} = {JSON.stringify(value)}
        </code>
      ))}
      {item.body === undefined ? null : (
        <code className="text-fg-muted font-mono text-xs wrap-anywhere">
          {JSON.stringify(item.body)}
        </code>
      )}
    </li>
  );
}
