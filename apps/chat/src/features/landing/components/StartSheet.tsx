import { ComposerTools } from "~/features/landing/components/ComposerTools";

// The empty #general every workspace starts with. Its send button is the way in.
export function StartSheet({ signInHref }: { signInHref: string }) {
  return (
    <section
      id="general"
      data-sheet="general"
      className="mx-auto w-full max-w-5xl"
    >
      <div className="rounded-panel bg-surface shadow-menu flex flex-col gap-10 px-5 pt-12 pb-5 sm:gap-16 sm:px-8 sm:pt-20 sm:pb-8">
        <h2 className="trail-title font-display font-semibold sm:px-6">
          This is the start of #general
        </h2>
        <a
          href={signInHref}
          className="chat-start rounded-panel bg-raised/70 hover:bg-raised flex flex-col gap-3 transition-colors duration-150"
        >
          <span className="text-fg-muted px-5 pt-5 text-lg">
            <span className="trail-caret trail-blink" />
            Message #general
          </span>
          <span className="flex items-center justify-between gap-2 p-2.5">
            <span
              inert
              aria-hidden
              className="flex min-w-0 items-center max-sm:hidden"
            >
              <ComposerTools />
            </span>
            <span className="rounded-control bg-accent text-accent-ink inline-flex h-14 items-center px-8 text-lg font-semibold max-sm:w-full max-sm:justify-center">
              Sign in
            </span>
          </span>
        </a>
      </div>
    </section>
  );
}
