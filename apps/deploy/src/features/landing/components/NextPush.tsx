import { DeploySurface } from "~/features/landing/components/DeploySurface";

// The last sheet: a terminal line that waits for the visitor.
export function NextPush({ signInHref }: { signInHref: string }) {
  return (
    <section
      id="next"
      data-sheet="next"
      className="mx-auto w-full max-w-4xl scroll-mt-10"
    >
      <DeploySurface className="flex flex-col gap-10 px-6 pt-14 pb-10 sm:px-16 sm:pt-20 sm:pb-14">
        <h2 className="trail-title font-display font-semibold">
          git push
          <span className="trail-caret trail-blink deploy-caret" />
        </h2>
        <div className="flex flex-col gap-8 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-fg-muted max-w-md text-lg leading-8">
            Start with a server, then add an app from GitHub. Deploy is open to
            invited workspaces for now.
          </p>
          <a
            href={signInHref}
            className="rounded-control bg-accent text-accent-ink inline-flex h-14 items-center self-start px-8 text-lg font-semibold transition-opacity duration-150 hover:opacity-85 sm:self-auto"
          >
            Sign in
          </a>
        </div>
      </DeploySurface>
    </section>
  );
}
