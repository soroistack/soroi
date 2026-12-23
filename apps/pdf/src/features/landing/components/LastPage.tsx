import { PageSheet } from "~/features/landing/components/PageSheet";

// The last page: a line to sign on, with the way in at its end.
export function LastPage({ signInHref }: { signInHref: string }) {
  return (
    <section id="line" data-sheet="line" className="mx-auto w-full max-w-4xl">
      <PageSheet className="flex flex-col gap-14 px-6 pt-14 pb-12 sm:gap-20 sm:px-16 sm:pt-20 sm:pb-16">
        <h2 className="trail-title font-display font-semibold">
          Sign here, no pen
        </h2>
        <div className="pdf-line flex items-end gap-4 pb-5">
          <svg
            viewBox="0 0 24 24"
            aria-hidden
            className="text-fg-subtle size-7 fill-none stroke-current stroke-2"
          >
            <path d="M5 5C10 9 15 15 19 20M19 4C14 9 9 15 4 20" />
          </svg>
          <a
            href={signInHref}
            className="rounded-control bg-accent text-accent-ink ml-auto inline-flex h-14 items-center px-8 text-lg font-semibold transition-opacity duration-150 hover:opacity-85"
          >
            Sign in
          </a>
        </div>
      </PageSheet>
    </section>
  );
}
