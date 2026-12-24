import { ConnectAgent } from "~/features/prototypes/components/ConnectAgent";

export function EmptyBoard({ signInHref }: { signInHref: string }) {
  return (
    <section
      id="empty"
      data-sheet="empty"
      className="design-board shadow-menu rounded-panel mx-auto flex w-full max-w-5xl scroll-mt-10 flex-col items-start gap-8 px-5 py-14 sm:px-16 sm:py-20"
    >
      <h2 className="trail-title font-display font-semibold">An empty board</h2>
      <p className="text-fg-muted max-w-xl text-lg leading-8">
        No screens yet. They show up here when your agent pushes the first ones.
      </p>
      <a
        href={signInHref}
        className="rounded-control bg-accent text-accent-ink inline-flex h-14 items-center px-8 text-lg font-semibold transition-opacity duration-150 hover:opacity-85"
      >
        Sign in
      </a>
      <div className="mt-6 w-full">
        <ConnectAgent />
      </div>
    </section>
  );
}
