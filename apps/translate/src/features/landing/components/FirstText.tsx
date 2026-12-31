import { LOCALES } from "~/features/landing/demo-project";

const HELLO = { en: "Hello", et: "Tere", fi: "" };

// The last sheet: a new key with one language left to write.
export function FirstText({ signInHref }: { signInHref: string }) {
  return (
    <section
      id="hello"
      data-sheet="hello"
      className="mx-auto w-full max-w-6xl scroll-mt-10"
    >
      <div className="rounded-panel bg-surface shadow-menu flex flex-col gap-10 px-5 pt-12 pb-10 sm:px-12 sm:pt-16 sm:pb-14">
        <h2 className="trail-title font-display font-semibold">
          Start with hello
        </h2>
        <dl className="grid gap-2 sm:grid-cols-3">
          {LOCALES.map(({ code, name }) => (
            <div
              key={code}
              className="bg-raised/60 rounded-control flex flex-col gap-1 px-5 py-4"
            >
              <dt className="text-caption text-fg-subtle flex items-center gap-1.5">
                <span className="text-fg-muted font-mono uppercase">
                  {code}
                </span>
                {name}
              </dt>
              <dd
                lang={code}
                className="min-h-8 pl-0.5 text-2xl leading-8 font-medium"
              >
                {HELLO[code] || <span className="trail-caret trail-blink" />}
              </dd>
            </div>
          ))}
        </dl>
        <a
          href={signInHref}
          className="rounded-control bg-accent text-accent-ink inline-flex h-14 items-center self-start px-8 text-lg font-semibold transition-opacity duration-150 hover:opacity-85"
        >
          Sign in
        </a>
      </div>
    </section>
  );
}
