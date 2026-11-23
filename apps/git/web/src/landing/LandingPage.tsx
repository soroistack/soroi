import type { PageOf } from "../app/types";
import { RepoList } from "../repos/RepoList";
import { buttonClasses } from "../ui/buttonClasses";
import { Kbd } from "../ui/Kbd";
import { Link } from "../ui/Link";
import { PushTerminal } from "./PushTerminal";
import { SelfHostSection } from "./SelfHostSection";

const features = [
  ["Push and pull", "Over SSH with your keys, or over HTTPS with an access token."],
  ["Browse code", "Files, READMEs, commits, branches, tags, blame and diffs."],
  ["Merge requests", "Comment on lines, approve, see conflicts early, and merge with one click."],
  ["CI results", "Every run shows on its commit and merge request. Start builds in any CI with webhooks."],
  ["Import and mirror", "Copy a repository from GitHub once, or keep it in sync."],
  ["Single sign-on", "Log in with Keycloak, Authentik, Google or any other OIDC provider."],
];

const facts = ["one binary", "one data folder", "about 25 MB of memory", "webhooks for any CI"];

const leftOut = ["Issues", "Package registry", "Wiki", "Pages", "Boards"];

const paletteExamples: [string, string][] = [
  ["shop", "open a repository"],
  ["cart.js", "open a file"],
  ["applyDiscount", "find a line of code"],
  [":42", "jump to line 42"],
  ["release", "switch branch or tag"],
  ["merge", "see merge requests"],
  ["tokens", "change a setting"],
];

const sectionTitle = "font-display text-2xl font-medium tracking-tight sm:text-3xl";

export function LandingPage({ page }: { page: PageOf<"landing"> }) {
  const { data } = page;
  return (
    <div className="space-y-24 pt-4 pb-16 sm:space-y-32 sm:pt-12">
      <section className="grid grid-cols-1 items-center gap-12 lg:grid-cols-[1fr_1.1fr]">
        <div>
          <h1 className="max-w-xl font-display text-4xl font-medium tracking-tight sm:text-hero">Git hosting with nothing extra.</h1>
          <p className="mt-6 max-w-lg text-lg leading-8 text-fg-muted">
            Push over SSH or HTTPS, review merge requests line by line, and connect the CI you already run. One program, one data folder.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link href={data.signupAllowed ? "/signup" : "/login"} className={buttonClasses("primary", "lg")}>
              {data.signupAllowed ? "Create an account" : "Log in"}
            </Link>
            <a href="#self-host" className={buttonClasses("ghost", "lg")}>
              Host it yourself
            </a>
          </div>
          <ul className="mt-8 flex flex-wrap gap-x-5 gap-y-2 font-mono text-xs text-fg-subtle">
            {facts.map((f) => (
              <li key={f} className="flex items-center gap-2">
                <span className="size-1.5 rounded-full bg-accent" />
                {f}
              </li>
            ))}
          </ul>
        </div>
        <div className="min-w-0">
          <PushTerminal sshExample={data.sshExample} />
        </div>
      </section>

      <section className="grid grid-cols-1 gap-8 lg:grid-cols-[2fr_3fr] lg:gap-10">
        <h2 className={sectionTitle}>What you get</h2>
        <dl className="divide-y divide-line border-y border-line">
          {features.map(([title, text]) => (
            <div key={title} className="grid gap-1 py-4 sm:grid-cols-[12rem_1fr] sm:gap-6">
              <dt className="font-medium text-fg">{title}</dt>
              <dd className="text-fg-muted">{text}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="grid grid-cols-1 gap-8 lg:grid-cols-[2fr_3fr] lg:gap-10">
        <div>
          <h2 className={sectionTitle}>Left out on purpose</h2>
          <p className="mt-4 max-w-md leading-7 text-fg-muted">
            Keep using the tools you already have for these. Fewer features means faster pages and less to keep up to date.
          </p>
        </div>
        <ul className="flex flex-wrap gap-x-8 gap-y-3 font-display text-2xl font-medium tracking-tight text-fg-subtle sm:text-4xl">
          {leftOut.map((f) => (
            <li key={f} className="line-through decoration-accent decoration-2">
              {f}
            </li>
          ))}
        </ul>
      </section>

      <section className="grid grid-cols-1 gap-8 lg:grid-cols-[2fr_3fr] lg:gap-10">
        <div>
          <h2 className={sectionTitle}>One key to get anywhere</h2>
          <p className="mt-4 max-w-md leading-7 text-fg-muted">
            Press <Kbd>⌘K</Kbd> and type. Jump to any repository, file, line of code, branch, merge request or setting.
          </p>
        </div>
        <ul className="divide-y divide-line border-y border-line">
          {paletteExamples.map(([typed, result]) => (
            <li key={typed} className="grid grid-cols-2 items-center gap-6 py-3 sm:grid-cols-[12rem_1fr]">
              <span className="truncate font-mono text-sm text-fg">{typed}</span>
              <span className="text-fg-muted">{result}</span>
            </li>
          ))}
        </ul>
      </section>

      {data.repos.length > 0 && (
        <section className="grid grid-cols-1 gap-8 lg:grid-cols-[2fr_3fr] lg:gap-10">
          <div>
            <h2 className={sectionTitle}>Public repositories</h2>
            <p className="mt-4 text-fg-muted">Browse them without an account.</p>
          </div>
          <div className="min-w-0">
            <RepoList repos={data.repos} />
          </div>
        </section>
      )}

      <SelfHostSection data={data} />
    </div>
  );
}
