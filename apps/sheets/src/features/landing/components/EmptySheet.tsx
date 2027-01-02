// The first cells of a new sheet, large. Sign in sits in the next free cell.
export function EmptySheet({ signInHref }: { signInHref: string }) {
  return (
    <section id="new" data-sheet="new" className="mx-auto w-full max-w-6xl">
      <div className="sheets-empty bg-surface shadow-menu rounded-panel">
        <span aria-hidden />
        <span aria-hidden>A</span>
        <span aria-hidden>B</span>
        <span aria-hidden>C</span>
        <span aria-hidden>1</span>
        <h2 className="trail-title font-display font-semibold">
          <span className="trail-caret trail-blink" />
          A1 is empty
        </h2>
        <i aria-hidden />
        <i aria-hidden />
        <span aria-hidden>2</span>
        <a
          href={signInHref}
          className="bg-accent text-accent-ink flex items-center px-6 text-lg font-semibold transition-opacity duration-150 hover:opacity-85 sm:px-10"
        >
          Sign in
        </a>
        <i aria-hidden />
        <i aria-hidden />
        <span aria-hidden>3</span>
        <i aria-hidden />
        <i aria-hidden />
        <i aria-hidden />
      </div>
    </section>
  );
}
