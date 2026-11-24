export function Kbd({ children }: { children: string }) {
  return (
    <kbd className="rounded-chip border-line-strong bg-raised/70 text-2xs text-fg-muted shadow-kbd inline-flex h-5 min-w-5 items-center justify-center border px-1.5 font-mono leading-none">
      {children}
    </kbd>
  );
}
