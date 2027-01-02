import { Stamp } from "~/features/landing/components/Stamp";

// The front of an envelope that still waits for its address.
export function StartSheet({ signInHref }: { signInHref: string }) {
  return (
    <section
      id="start"
      data-sheet="start"
      className="mx-auto w-full max-w-5xl scroll-mt-10"
    >
      <div className="rounded-panel send-front flex flex-col gap-10 px-5 pt-6 pb-10 sm:px-14 sm:pt-12 sm:pb-14">
        <div className="self-end">
          <Stamp />
        </div>
        <div className="flex flex-col gap-6">
          <h2 className="trail-title font-display font-semibold">
            Send the first one
          </h2>
          <div className="flex flex-col items-start gap-6 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-fg-muted max-w-md text-lg leading-8">
              Add your domain, set its records and send yourself a test. Then
              make an API key for your app.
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
