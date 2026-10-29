import { Link } from "@tanstack/react-router";
import { buttonVariants } from "~/ui/button-variants";

export function NotFound() {
  return (
    <main className="mx-auto flex w-full max-w-xl flex-1 flex-col items-start justify-center gap-6 px-4 py-24 sm:px-8">
      <div aria-hidden className="relative size-20">
        <div className="border-line-strong absolute inset-0 rounded-full border border-dashed" />
        <div className="absolute inset-0 animate-[spin_12s_linear_infinite] motion-reduce:animate-none">
          <span className="bg-danger absolute -top-1 left-1/2 size-2 -translate-x-1/2 rounded-full shadow-[0_0_10px_var(--color-danger)]" />
        </div>
        <span className="border-line bg-raised/60 absolute inset-[30%] rounded-full border" />
      </div>
      <div className="flex flex-col gap-2">
        <p className="text-fg-subtle font-mono text-xs">404 · signal lost</p>
        <h1 className="font-display text-[2.25rem] leading-tight font-medium tracking-tight">
          Lost in space
        </h1>
        <p className="text-fg-muted">
          Nothing answers at this address. It may have moved, or it never
          launched.
        </p>
      </div>
      <Link to="/" className={buttonVariants({ variant: "primary" })}>
        Back to mission control
      </Link>
    </main>
  );
}
