import { PanelSheet } from "~/features/landing/components/PanelSheet";

export function StartSheet({ signInHref }: { signInHref: string }) {
  return (
    <section
      id="start"
      data-sheet="start"
      className="mx-auto w-full max-w-5xl scroll-mt-10"
    >
      <PanelSheet className="flex flex-col gap-6 px-5 py-10 sm:px-14 sm:py-14">
        <h2 className="trail-title font-display font-semibold">
          Try it with demo accounts
        </h2>
        <div className="flex flex-col items-start gap-6 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-fg-muted max-w-lg text-lg leading-8">
            Add a demo Google or Meta account and change anything you like. No
            real money moves. Your own ad accounts cannot be connected yet.
          </p>
          <a
            href={signInHref}
            className="rounded-control bg-accent text-accent-ink inline-flex h-14 shrink-0 items-center px-8 text-lg font-semibold transition-opacity duration-150 hover:opacity-85"
          >
            Sign in
          </a>
        </div>
      </PanelSheet>
    </section>
  );
}
