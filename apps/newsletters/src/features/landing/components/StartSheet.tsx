export function StartSheet({ signInHref }: { signInHref: string }) {
  return (
    <section
      id="start"
      data-sheet="start"
      className="mx-auto w-full max-w-5xl scroll-mt-10"
    >
      <div className="news-start flex flex-col gap-6 px-5 py-10 sm:px-14 sm:py-14">
        <h2 className="trail-title font-display font-semibold">
          Send your first one
        </h2>
        <div className="flex flex-col items-start gap-6 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-fg-muted max-w-md text-lg leading-8">
            Bring your contacts, connect your agent and tell it the news. Send
            yourself a test before it goes to everybody.
          </p>
          <a
            href={signInHref}
            className="rounded-control bg-accent text-accent-ink inline-flex h-14 shrink-0 items-center px-8 text-lg font-semibold transition-opacity duration-150 hover:opacity-85"
          >
            Sign in
          </a>
        </div>
      </div>
    </section>
  );
}
