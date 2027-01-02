import { useKeys } from "~/features/shortcuts/use-keys";

export function useRowKeys(
  ids: string[],
  cursor: string | null,
  setCursor: (id: string) => void,
) {
  const at = cursor ? ids.indexOf(cursor) : -1;
  const go = (index: number) => {
    const id = ids[Math.max(0, Math.min(index, ids.length - 1))];
    if (id) setCursor(id);
  };
  useKeys({
    down: () => go(at + 1),
    up: () => go(at - 1),
    first: () => go(0),
    last: () => go(ids.length - 1),
  });
}
