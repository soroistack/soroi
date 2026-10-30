import { useNow } from "~/features/databases/components/use-now";
import { timeAgo } from "~/features/databases/database-status";

// "2 h ago" that renders the same text on the server and in hydration.
export function TimeAgo({ at }: { at: Date | string }) {
  const now = useNow();
  return timeAgo(at, now);
}
