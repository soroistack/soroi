// The empty first page, as the last sheet. The app says the same words on a new document.
export function FirstPage({ signInHref }: { signInHref: string }) {
  return (
    <section id="first" data-sheet="first" className="mx-auto w-full max-w-4xl">
      <div className="docs-blank flex flex-col items-start gap-10">
        <h2 className="trail-title font-display font-semibold">
          <span className="trail-caret trail-blink" />
          Start writing
        </h2>
        <a
          href={signInHref}
          className="rounded-control docs-blank-button inline-flex h-14 items-center px-8 text-lg font-semibold transition-opacity duration-150 hover:opacity-85"
        >
          Sign in
        </a>
      </div>
    </section>
  );
}
