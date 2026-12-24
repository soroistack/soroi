// The last folder is the visitor's own.
export function EmptyFolder({ signInHref }: { signInHref: string }) {
  return (
    <section id="empty" data-sheet="empty" className="mx-auto w-full max-w-4xl">
      <div className="files-folder files-empty">
        <span aria-hidden className="files-tab" />
        <span aria-hidden className="files-back rounded-panel" />
        <div className="files-front rounded-panel relative flex flex-col items-start gap-8 px-6 pt-12 pb-10 sm:px-16 sm:pt-16 sm:pb-14">
          <h2 className="trail-title font-display font-semibold">
            This folder is empty
          </h2>
          <a
            href={signInHref}
            className="rounded-control bg-accent text-accent-ink inline-flex h-14 items-center px-8 text-lg font-semibold transition-opacity duration-150 hover:opacity-85"
          >
            Sign in
          </a>
        </div>
      </div>
    </section>
  );
}
