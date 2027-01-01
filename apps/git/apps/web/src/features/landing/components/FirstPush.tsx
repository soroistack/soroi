import { LaneSheet } from "~/features/landing/components/LaneSheet";

export function FirstPush({
  sshExample,
  signInHref,
}: {
  sshExample: string;
  signInHref: string;
}) {
  return (
    <section id="first" data-sheet="first" className="mx-auto w-full max-w-6xl">
      <LaneSheet className="flex flex-col gap-10 px-5 pt-12 pb-10 sm:px-12 sm:pt-16 sm:pb-14">
        <h2 className="trail-title font-display font-semibold">
          Your first push
        </h2>
        <pre className="rounded-panel bg-term text-term-fg overflow-x-auto px-5 py-4 font-mono text-sm leading-8">
          {`$ git remote add origin ${sshExample}\n$ git push -u origin main`}
        </pre>
        <div className="flex flex-col gap-8 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-fg-muted max-w-xl text-lg leading-8">
            Make a repository, add your SSH key, and push what you have.
          </p>
          <a
            href={signInHref}
            className="rounded-control bg-accent text-accent-ink inline-flex h-14 shrink-0 items-center self-start px-8 text-lg font-semibold transition-opacity duration-150 hover:opacity-85 sm:self-auto"
          >
            Sign in
          </a>
        </div>
      </LaneSheet>
    </section>
  );
}
