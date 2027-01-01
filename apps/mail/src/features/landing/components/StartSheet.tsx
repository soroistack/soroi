import { StampSheet } from "~/features/landing/components/StampSheet";

export function StartSheet({ signInHref }: { signInHref: string }) {
  return (
    <section id="start" data-sheet="start" className="mx-auto w-full max-w-6xl">
      <StampSheet className="flex flex-col gap-10 px-7 pt-14 pb-12 sm:px-16 sm:pt-20 sm:pb-16">
        <h2 className="trail-title font-display font-semibold">
          Start with one address
        </h2>
        <div className="flex flex-col gap-8 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-fg-muted max-w-xl text-lg leading-8">
            Sign in and copy your forwarding address into the Gmail settings.
            New mail comes here from then on, and Gmail keeps its own copy.
          </p>
          <a
            href={signInHref}
            className="rounded-control bg-accent text-accent-ink inline-flex h-14 shrink-0 items-center self-start px-8 text-lg font-semibold transition-opacity duration-150 hover:opacity-85 sm:self-auto"
          >
            Sign in
          </a>
        </div>
      </StampSheet>
    </section>
  );
}
