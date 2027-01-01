import type { KeyId } from "~/features/shortcuts/keys";
import { useSyncExternalStore } from "react";
import {
  handlerOf,
  onStartedKey,
  startedKey,
} from "~/features/shortcuts/bindings";
import { KeyHint } from "~/features/shortcuts/components/KeyHint";
import { KEY_IDS, keyInfo } from "~/features/shortcuts/keys";

export function HintBar({ ids }: { ids: KeyId[] }) {
  const started = useSyncExternalStore(onStartedKey, startedKey, () => "");
  const hints = started
    ? KEY_IDS.filter((id) => handlerOf(id)).flatMap((id) => {
        const keys = keyInfo(id).keys.find((item) =>
          item.startsWith(`${started} `),
        );
        return keys ? [{ id, keys: keys.slice(started.length + 1) }] : [];
      })
    : ids.map((id) => ({ id, keys: keyInfo(id).keys[0]! }));
  return (
    <p className="text-fg-subtle text-caption hidden h-9 shrink-0 items-center justify-center gap-5 overflow-hidden px-4 whitespace-nowrap pointer-fine:md:flex">
      {hints.map(({ id, keys }) => (
        <span key={id} className="flex items-center gap-1.5">
          <KeyHint keys={keys} className="text-fg-muted opacity-100" />
          <span className="inline-block first-letter:uppercase">
            {keyInfo(id).label}
          </span>
        </span>
      ))}
    </p>
  );
}
