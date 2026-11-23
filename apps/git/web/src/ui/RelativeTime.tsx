import { relativeTime } from "./time";

export function RelativeTime({ unix }: { unix: number }) {
  const date = new Date(unix * 1000);
  return (
    <time dateTime={date.toISOString()} title={date.toLocaleString()}>
      {relativeTime(unix)}
    </time>
  );
}
