export function Kbd({ children }: { children: string }) {
  return (
    <kbd className="inline-flex h-5 min-w-5 items-center justify-center rounded-chip border border-line-strong bg-raised/70 px-1.5 font-mono text-2xs leading-none text-fg-muted shadow-kbd">
      {children}
    </kbd>
  );
}
