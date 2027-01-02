import { KeyTag } from "~/features/landing/components/KeyTag";

// The last sheet: a secret nobody has written down yet.
export function WifiSheet({ signInHref }: { signInHref: string }) {
  return (
    <KeyTag className="flex flex-col gap-10 px-6 pt-14 pb-10 sm:px-16 sm:pt-20 sm:pb-16">
      <h2 className="trail-title font-display font-semibold">
        What was the Wi&#8209;Fi password?
      </h2>
      <div className="flex flex-wrap items-center justify-between gap-6">
        <p className="text-fg-muted max-w-sm text-lg leading-8">
          Write it down once, where only the right people can look.
        </p>
        <a
          href={signInHref}
          className="rounded-control bg-accent text-accent-ink inline-flex h-14 items-center px-8 text-lg font-semibold transition-opacity duration-150 hover:opacity-85"
        >
          Sign in
        </a>
      </div>
    </KeyTag>
  );
}
