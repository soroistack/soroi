export function Kbd({ children }: { children: string }) {
  return (
    <kbd className="rounded-chip bg-raised text-2xs text-fg-muted inline-flex h-5 min-w-5 items-center justify-center px-1.5 font-mono leading-none">
      {children}
    </kbd>
  );
}
