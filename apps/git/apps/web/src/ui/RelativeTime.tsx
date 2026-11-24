import { useNow } from "~/ui/now-context";
import { relativeTime } from "~/ui/relative-time";

export function RelativeTime({ unix }: { unix: number }) {
  const now = useNow();
  const date = new Date(unix * 1000);
  return (
    <time
      dateTime={date.toISOString()}
      title={date.toISOString().replace("T", " ").slice(0, 16) + " UTC"}
    >
      {relativeTime(unix, now)}
    </time>
  );
}
