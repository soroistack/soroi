import { PageSheet } from "~/features/landing/components/PageSheet";

// The last page of the stack, with the way in.
export function LastPage({ signInHref }: { signInHref: string }) {
  return (
    <section id="last" data-sheet="last" className="mx-auto w-full max-w-4xl">
      <PageSheet className="flex flex-col items-start gap-10 px-6 pt-14 pb-12 sm:gap-14 sm:px-16 sm:pt-20 sm:pb-16">
        <h2 className="trail-title font-display font-semibold">
          Leave the printer off
        </h2>
        <a
          href={signInHref}
          className="rounded-control bg-accent text-accent-ink inline-flex h-14 items-center px-8 text-lg font-semibold transition-opacity duration-150 hover:opacity-85"
        >
          Sign in
        </a>
      </PageSheet>
    </section>
  );
}
