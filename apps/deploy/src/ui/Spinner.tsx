import { cn } from "~/ui/class-names";

export function Spinner({ className }: { className?: string }) {
  return (
    <span
      aria-hidden
      className={cn(
        "relative inline-block size-4 shrink-0 rounded-full border border-current/25",
        className,
      )}
    >
      <span className="absolute inset-0 animate-spin rounded-full motion-reduce:animate-none">
        <span className="absolute -top-[2px] left-1/2 size-[5px] -translate-x-1/2 rounded-full bg-current" />
      </span>
    </span>
  );
}
