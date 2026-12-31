// The last divider of the binder, with nothing behind it yet.
export function StartSheet({ signInHref }: { signInHref: string }) {
  return (
    <section
      id="start"
      data-sheet="start"
      className="mx-auto w-full max-w-5xl scroll-mt-10"
    >
      <div className="apis-divider apis-start">
        <div className="rounded-panel flex flex-col gap-6 px-5 py-14 sm:px-14 sm:py-20">
          <h2 className="trail-title font-display font-semibold">
            Write the first page
          </h2>
          <div className="flex flex-col items-start gap-6 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-fg-muted max-w-md text-lg leading-8">
              Sign in and copy one sentence to your agent, or start from an
              OpenAPI file. Nothing is public until you publish it.
            </p>
            <a
              href={signInHref}
              className="rounded-control bg-accent text-accent-ink inline-flex h-14 shrink-0 items-center px-8 text-lg font-semibold transition-opacity duration-150 hover:opacity-85"
            >
              Sign in
            </a>
          </div>
        </div>
      </div>
    </section>
  );
}
