export function LinkPreview({
  href,
  top,
  left,
}: {
  href: string;
  top: number;
  left: number;
}) {
  return (
    <div
      style={{ top, left }}
      className="rounded-control bg-surface shadow-menu text-fg-muted pointer-events-none absolute z-50 max-w-80 px-2.5 py-1.5 text-xs leading-5 break-all"
    >
      {href}
    </div>
  );
}
