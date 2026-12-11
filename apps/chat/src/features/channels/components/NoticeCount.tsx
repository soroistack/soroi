export function NoticeCount({ count }: { count: number }) {
  if (!count) return null;
  return (
    <span className="rounded-chip bg-accent text-accent-ink text-2xs min-w-5 px-1 text-center font-semibold tabular-nums">
      {count > 99 ? "99+" : count}
    </span>
  );
}
