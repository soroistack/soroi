// Pair the dot with a text label. Color alone never carries status.
export function LiveDot({ live }: { live: boolean }) {
  if (!live) {
    return (
      <span
        aria-hidden
        className="border-fg-subtle/60 inline-block size-2 shrink-0 rounded-full border"
      />
    );
  }
  return (
    <span aria-hidden className="relative inline-flex size-2 shrink-0">
      <span className="bg-rise animate-ping-slow absolute inset-0 rounded-full" />
      <span className="bg-rise relative size-2 rounded-full" />
    </span>
  );
}
