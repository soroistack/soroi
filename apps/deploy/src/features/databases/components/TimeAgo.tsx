import { useNow } from "~/features/databases/components/use-now";
import { useFormat } from "~/features/i18n/use-t";

// "2 h ago" that renders the same text on the server and in hydration.
export function TimeAgo({ at }: { at: Date | string }) {
  const format = useFormat();
  const now = useNow();
  return format.ago(at, now);
}
